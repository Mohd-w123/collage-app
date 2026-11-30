import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { studentApi } from '../lib/api';

export function FeesScreen() {
  const [summary, setSummary] = useState<any>(null);
  const [referrals, setReferrals] = useState<any>(null);
  const [amountInput, setAmountInput] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [paying, setPaying] = useState(false);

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
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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
        upiIntentUri: string | null;
        settlementTarget: string;
      }>('/student/payments/create-order', { amount: amt });

      if (order.gatewayProvider === 'ICICI' && order.checkoutUrl) {
        await Linking.openURL(order.checkoutUrl);
      } else {
        // Local dev sandbox confirmation
        const confirmRes = await studentApi.post<{ receipt: { receiptNo: string } }>('/student/payments/mock-confirm', {
          gatewayOrderId: order.gatewayOrderId,
        });
        Alert.alert(
          'Payment Verified',
          `₹${amt.toLocaleString('en-IN')} settled to ${order.settlementTarget}.\nReceipt: ${confirmRes.receipt?.receiptNo}`,
        );
      }
      await load();
    } catch (err) {
      Alert.alert('Payment Error', err instanceof Error ? err.message : 'Unable to initiate payment');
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
            <Text style={styles.payBtnText}>{paying ? 'Processing...' : 'Pay via ICICI Payment Gateway / UPI'}</Text>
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
  chipText: { fontSize: 12, fontWeight: '700', color: '#1e293b' },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 12, padding: 12, fontSize: 16, fontWeight: '700' },
  payBtn: { backgroundColor: '#1e3a8a', borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  payBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});
