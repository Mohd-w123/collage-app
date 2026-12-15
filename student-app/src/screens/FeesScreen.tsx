import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Modal, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { studentApi } from '../lib/api';

interface DummyOrderState {
  gatewayOrderId: string;
  amount: number;
  settlementTarget: string;
}

export function FeesScreen() {
  const [summary, setSummary] = useState<any>(null);
  const [referrals, setReferrals] = useState<any>(null);
  const [amountInput, setAmountInput] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [dummyOrder, setDummyOrder] = useState<DummyOrderState | null>(null);
  const [pendingIciciOrder, setPendingIciciOrder] = useState<DummyOrderState | null>(null);
  const [payMethod, setPayMethod] = useState<'UPI' | 'CARD' | 'NETBANKING'>('UPI');

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [feeRes, refRes] = await Promise.all([
        studentApi.get<{ feeSummary: any }>('/student/fees'),
        studentApi.get<any>('/student/referrals'),
      ]);
      setSummary(feeRes.feeSummary);
      setReferrals(refRes);
      if (feeRes.feeSummary.pendingFee > 0) {
        setAmountInput(String(feeRes.feeSummary.pendingFee));
      } else {
        setAmountInput('');
      }
    } catch {
      // Handled safely via unauthorizedHandler
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const verifyIciciOrderStatus = useCallback(
    async (orderId: string, amount: number, settlementTarget: string) => {
      setCheckingStatus(true);
      try {
        const res = await studentApi.get<{
          gatewayOrderId: string;
          status: 'SUCCESS' | 'PENDING' | 'FAILED';
          message?: string;
          receipt: { receiptNo: string } | null;
        }>(`/student/payments/orders/${encodeURIComponent(orderId)}/status`);

        if (res.status === 'SUCCESS') {
          setPendingIciciOrder(null);
          Alert.alert(
            'Payment Verified',
            `₹${amount.toLocaleString('en-IN')} credited → ${settlementTarget}\nReceipt: ${res.receipt?.receiptNo || 'Generated'}`,
          );
          await load();
        } else if (res.status === 'FAILED') {
          setPendingIciciOrder(null);
          Alert.alert(
            'Payment Not Completed',
            res.message || 'The transaction failed or was cancelled. Your fee balance was not changed.',
          );
          await load();
        } else {
          setPendingIciciOrder({ gatewayOrderId: orderId, amount, settlementTarget });
          Alert.alert(
            'Payment Pending Confirmation',
            'Your transaction is awaiting bank/UPI confirmation. Please tap "Verify Payment Status" below — do not make a duplicate payment.',
          );
        }
      } catch (err) {
        setPendingIciciOrder({ gatewayOrderId: orderId, amount, settlementTarget });
        Alert.alert('Status Check', err instanceof Error ? err.message : 'Unable to check payment status');
      } finally {
        setCheckingStatus(false);
      }
    },
    [load],
  );

  async function handlePay() {
    const amt = Number(amountInput);
    if (!amt || amt <= 0 || amt > summary.pendingFee) {
      Alert.alert('Invalid Amount', `Enter an amount between ₹1 and ₹${summary.pendingFee}`);
      return;
    }
    setPaying(true);
    try {
      const order = await studentApi.post<{
        gatewayProvider: 'MOCK' | 'ICICI';
        gatewayOrderId: string;
        checkoutUrl: string | null;
        settlementTarget: string;
      }>('/student/payments/create-order', { amount: amt });

      if (order.gatewayProvider === 'ICICI' && order.checkoutUrl) {
        setPendingIciciOrder({
          gatewayOrderId: order.gatewayOrderId,
          amount: amt,
          settlementTarget: order.settlementTarget,
        });
        await WebBrowser.openAuthSessionAsync(order.checkoutUrl, 'newindiancampus://payment-result');
        await verifyIciciOrderStatus(order.gatewayOrderId, amt, order.settlementTarget);
      } else {
        // Open interactive Dummy ICICI Sandbox modal (no real money deducted)
        setDummyOrder({
          gatewayOrderId: order.gatewayOrderId,
          amount: amt,
          settlementTarget: order.settlementTarget,
        });
      }
    } catch (err) {
      Alert.alert('Payment Error', err instanceof Error ? err.message : 'Unable to initiate payment');
    } finally {
      setPaying(false);
    }
  }

  async function completeDummyPayment(outcome: 'SUCCESS' | 'FAILED') {
    if (!dummyOrder) return;
    setPaying(true);
    try {
      const res = await studentApi.post<{ status: string; receipt: { receiptNo: string } | null }>(
        '/student/payments/mock-confirm',
        {
          gatewayOrderId: dummyOrder.gatewayOrderId,
          outcome,
          method: payMethod,
        },
      );
      const paidAmt = dummyOrder.amount;
      const target = dummyOrder.settlementTarget;
      setDummyOrder(null);
      if (res.status === 'FAILED') {
        Alert.alert('Test Payment Failed', 'Simulated failure recorded. Your fee balance was not changed.');
      } else {
        Alert.alert(
          'Dummy ICICI Payment Verified',
          `₹${paidAmt.toLocaleString('en-IN')} credited (Test Mode) → ${target}\nReceipt: ${res.receipt?.receiptNo}`,
        );
      }
      await load();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to complete test payment');
    } finally {
      setPaying(false);
    }
  }

  if (!summary) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Loading fee breakdown...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
    >
      <View style={styles.card}>
        <Text style={styles.heading}>Fee Summary</Text>
        <View style={styles.rowBetween}>
          <Text style={styles.muted}>Total Applicable &amp; Custom Fees</Text>
          <Text style={styles.val}>₹{summary.totalCharges.toLocaleString('en-IN')}</Text>
        </View>
        <View style={styles.rowBetween}>
          <Text style={styles.waiverText}>Referral Waivers Earned</Text>
          <Text style={styles.waiverText}>− ₹{summary.totalWaivers.toLocaleString('en-IN')}</Text>
        </View>
        <View style={styles.rowBetween}>
          <Text style={styles.muted}>Total Paid (Historical + Online)</Text>
          <Text style={styles.val}>− ₹{summary.totalPaid.toLocaleString('en-IN')}</Text>
        </View>
        <View style={[styles.rowBetween, styles.totalRow]}>
          <Text style={styles.totalLabel}>Net Pending Balance</Text>
          <Text style={styles.totalVal}>₹{summary.pendingFee.toLocaleString('en-IN')}</Text>
        </View>
      </View>

      {pendingIciciOrder && (
        <View style={[styles.card, styles.pendingCard]}>
          <Text style={styles.sectionTitle}>Pending ICICI Transaction</Text>
          <Text style={styles.muted}>
            Ref: {pendingIciciOrder.gatewayOrderId} · ₹{pendingIciciOrder.amount.toLocaleString('en-IN')}
          </Text>
          <Text style={styles.muted}>
            If you just completed UPI/Card/NetBanking, tap below to verify with ICICI before trying again.
          </Text>
          <TouchableOpacity
            style={styles.verifyBtn}
            disabled={checkingStatus}
            onPress={() =>
              verifyIciciOrderStatus(
                pendingIciciOrder.gatewayOrderId,
                pendingIciciOrder.amount,
                pendingIciciOrder.settlementTarget,
              )
            }
          >
            <Text style={styles.payBtnText}>
              {checkingStatus ? 'Checking ICICI Status...' : 'Verify Payment Status'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {summary.pendingFee > 0 && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Flexible Partial Payment (ICICI UPI)</Text>
          <View style={styles.chipRow}>
            {[2000, 5000, summary.pendingFee].map((preset, idx) => (
              <TouchableOpacity
                key={idx}
                style={styles.chip}
                onPress={() => setAmountInput(String(Math.min(preset, summary.pendingFee)))}
              >
                <Text style={styles.chipText}>{idx === 2 ? 'Pay Full' : `₹${preset}`}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            keyboardType="numeric"
            value={amountInput}
            onChangeText={setAmountInput}
            placeholder="Enter amount in ₹"
            style={styles.input}
          />
          <TouchableOpacity style={styles.payBtn} disabled={paying} onPress={handlePay}>
            <Text style={styles.payBtnText}>{paying ? 'Opening Gateway...' : 'Pay via ICICI Payment Gateway / UPI'}</Text>
          </TouchableOpacity>
        </View>
      )}

      {referrals?.referrals?.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>My Referral Waivers</Text>
          {referrals.referrals.map((r: any) => (
            <View key={r.id} style={styles.rowBetween}>
              <Text style={styles.muted}>Referred {r.referredStudent.studentName}</Text>
              <Text style={styles.waiverText}>₹{r.waiverAmount.toLocaleString('en-IN')} ({r.status})</Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Itemized Ledger</Text>
        {summary.entries.map((e: any) => (
          <View key={e.id} style={styles.rowBetween}>
            <Text style={[styles.muted, { flex: 1 }]}>{e.title}</Text>
            <Text style={styles.val}>{e.direction === 'CREDIT' ? '− ' : ''}₹{e.amount.toLocaleString('en-IN')}</Text>
          </View>
        ))}
      </View>

      {/* Interactive Dummy ICICI Payment Gateway Modal */}
      <Modal visible={Boolean(dummyOrder)} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.iciciHeader}>
              <Text style={styles.iciciTitle}>ICICI Payment Gateway (Dummy Sandbox)</Text>
              <Text style={styles.iciciSub}>Test mode only — no real money is deducted</Text>
            </View>
            <View style={styles.modalBody}>
              <Text style={styles.muted}>Order: {dummyOrder?.gatewayOrderId}</Text>
              <Text style={styles.muted}>Settlement: {dummyOrder?.settlementTarget}</Text>
              <Text style={styles.modalAmount}>₹{dummyOrder?.amount.toLocaleString('en-IN')}</Text>

              <Text style={styles.methodLabel}>Select Payment Method</Text>
              <View style={styles.chipRow}>
                {(['UPI', 'CARD', 'NETBANKING'] as const).map((m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => setPayMethod(m)}
                    style={[styles.chip, payMethod === m && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, payMethod === m && styles.chipTextActive]}>{m}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={styles.successBtn}
                disabled={paying}
                onPress={() => completeDummyPayment('SUCCESS')}
              >
                <Text style={styles.payBtnText}>{paying ? 'Processing...' : 'Simulate Payment Success'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.failBtn}
                disabled={paying}
                onPress={() => completeDummyPayment('FAILED')}
              >
                <Text style={styles.failBtnText}>Simulate Payment Failure</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelLink} onPress={() => setDummyOrder(null)}>
                <Text style={styles.muted}>Cancel &amp; Return</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heading: { fontSize: 17, fontWeight: '700', color: '#0f172a', marginBottom: 4 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginBottom: 4 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#e2e8f0', gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  muted: { color: '#64748b', fontSize: 12 },
  val: { color: '#0f172a', fontSize: 13, fontWeight: '600' },
  waiverText: { color: '#047857', fontSize: 12, fontWeight: '700' },
  totalRow: { borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 10 },
  totalLabel: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  totalVal: { fontSize: 18, fontWeight: '800', color: '#1e3a8a' },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  chipActive: { backgroundColor: '#1e3a8a', borderColor: '#1e3a8a' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#1e293b' },
  chipTextActive: { color: '#fff' },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 12, padding: 12, fontSize: 16, fontWeight: '700' },
  payBtn: { backgroundColor: '#1e3a8a', borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  pendingCard: { borderColor: '#f59e0b', backgroundColor: '#fffbeb' },
  verifyBtn: { backgroundColor: '#b45309', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  payBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  iciciHeader: { backgroundColor: '#c2410c', padding: 18 },
  iciciTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  iciciSub: { color: '#ffedd5', fontSize: 12, marginTop: 2 },
  modalBody: { padding: 18, gap: 10 },
  modalAmount: { fontSize: 26, fontWeight: '800', color: '#1e3a8a', marginVertical: 4 },
  methodLabel: { fontSize: 12, fontWeight: '700', color: '#334155' },
  successBtn: { backgroundColor: '#047857', borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 6 },
  failBtn: { backgroundColor: '#ffe4e6', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  failBtnText: { color: '#be123c', fontWeight: '700', fontSize: 13 },
  cancelLink: { alignItems: 'center', paddingVertical: 6 },
});
