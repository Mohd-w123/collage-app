import React, { useCallback, useEffect, useState } from 'react';
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { getApiUrl, getStudentToken, studentApi } from '../lib/api';

export function ReceiptsScreen() {
  const [receipts, setReceipts] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await studentApi.get<{ receipts: any[] }>('/student/payments/receipts');
      setReceipts(res.receipts);
    } catch {
      // Handled safely via unauthorizedHandler
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function openPdf(receiptId: string) {
    const [token, baseUrl] = await Promise.all([getStudentToken(), getApiUrl()]);
    const url = `${baseUrl}/receipts/${receiptId}/pdf?token=${encodeURIComponent(token || '')}`;
    await Linking.openURL(url);
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
    >
      <Text style={styles.heading}>Official Payment Receipts</Text>
      <Text style={styles.sub}>Includes online ICICI UPI and official counter receipts</Text>

      {receipts.map((r) => (
        <View key={r.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.receiptNo}>{r.receiptNo}</Text>
              <Text style={styles.muted}>
                {r.paymentMode} · {new Date(r.issuedAt).toLocaleDateString('en-IN')}
              </Text>
              <Text style={styles.amount}>₹{r.amount.toLocaleString('en-IN')}</Text>
            </View>
            <TouchableOpacity style={styles.pdfBtn} onPress={() => openPdf(r.id)}>
              <Text style={styles.pdfBtnText}>View PDF</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}

      {receipts.length === 0 && (
        <View style={styles.card}>
          <Text style={styles.muted}>No online or counter payment receipts issued yet.</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, gap: 12 },
  heading: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  sub: { fontSize: 12, color: '#64748b', marginBottom: 4 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#e2e8f0' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  receiptNo: { fontSize: 14, fontWeight: '700', color: '#1e3a8a' },
  muted: { fontSize: 12, color: '#64748b', marginTop: 2 },
  amount: { fontSize: 16, fontWeight: '800', color: '#0f172a', marginTop: 4 },
  pdfBtn: { backgroundColor: '#1e3a8a', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10 },
  pdfBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 },
});
