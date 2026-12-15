import React, { useCallback, useEffect, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useStudentAuth } from '../context/AuthContext';
import { studentApi } from '../lib/api';

interface DashboardPayload {
  profile: {
    registrationNo: string;
    studentName: string;
    studyYear: number;
    college: { name: string; code: string };
    course: { name: string; admissionType: string };
    session: { name: string };
  };
  fees: {
    totalCharges: number;
    totalPaid: number;
    totalWaivers: number;
    pendingFee: number;
  };
  referrals: {
    approvedCount: number;
    totalWaiverEarned: number;
  };
  documents: {
    totalRequired: number;
    approved: number;
    pending: number;
    rejected: number;
  };
}

export function DashboardScreen({ navigation }: { navigation: { navigate: (name: string) => void } }) {
  const { logout } = useStudentAuth();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await studentApi.get<DashboardPayload>('/student/dashboard');
      setData(res);
    } catch {
      // Unauthorized errors auto-clear token and return to login
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Loading dashboard...</Text>
      </View>
    );
  }

  const docRatio = data.documents.totalRequired > 0 ? data.documents.approved / data.documents.totalRequired : 0;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
    >
      {/* Hero Student & Pending Fee Card */}
      <View style={styles.heroCard}>
        <View style={styles.rowBetween}>
          <View style={styles.heroLogoWrap}>
            <Image source={require('../../assets/logo.png')} style={styles.heroLogo} resizeMode="contain" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroCollege}>{data.profile.college.name}</Text>
            <Text style={styles.heroName}>{data.profile.studentName}</Text>
            <Text style={styles.heroMeta}>
              {data.profile.registrationNo} · {data.profile.course.name} (Yr {data.profile.studyYear})
            </Text>
          </View>
          <TouchableOpacity onPress={logout} style={styles.logoutPill}>
            <Text style={styles.logoutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.heroFooter}>
          <View>
            <Text style={styles.heroBalanceLabel}>Net Pending Fee</Text>
            <Text style={styles.heroBalance}>₹{data.fees.pendingFee.toLocaleString('en-IN')}</Text>
          </View>
          <TouchableOpacity style={styles.payNowBtn} onPress={() => navigation.navigate('Fees')}>
            <Text style={styles.payNowText}>Pay Now →</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Quick Actions */}
      <View style={styles.quickGrid}>
        {[
          { label: 'Pay Fees', target: 'Fees' },
          { label: 'Upload Docs', target: 'Docs' },
          { label: 'My Course', target: 'Course' },
          { label: 'Receipts', target: 'Receipts' },
        ].map((item) => (
          <TouchableOpacity key={item.target} style={styles.quickTile} onPress={() => navigation.navigate(item.target)}>
            <Text style={styles.quickLabel}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Referral Waiver Card */}
      <View style={[styles.card, styles.waiverCard]}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.waiverTitle}>Referral Waivers Earned</Text>
            <Text style={styles.muted}>
              {data.referrals.approvedCount} approved referral(s) credited to your fee
            </Text>
          </View>
          <Text style={styles.waiverAmount}>₹{data.referrals.totalWaiverEarned.toLocaleString('en-IN')}</Text>
        </View>
      </View>

      {/* Documents Progress */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Document Verification</Text>
          <Text style={styles.approvedCount}>
            {data.documents.approved} / {data.documents.totalRequired} Approved
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.round(docRatio * 100)}%` }]} />
        </View>
        {data.documents.rejected > 0 && (
          <TouchableOpacity style={styles.alertBox} onPress={() => navigation.navigate('Docs')}>
            <Text style={styles.alertText}>
              {data.documents.rejected} document(s) rejected. Tap to view remarks and re-upload.
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  muted: { color: '#64748b', fontSize: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  heroCard: { backgroundColor: '#1e3a8a', borderRadius: 20, padding: 18, gap: 14 },
  heroLogoWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffffff',
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroLogo: { width: '100%', height: '100%', borderRadius: 20 },
  heroCollege: { color: '#c7d2fe', fontSize: 12 },
  heroName: { color: '#fff', fontSize: 19, fontWeight: '700', marginTop: 2 },
  heroMeta: { color: '#e0e7ff', fontSize: 12, marginTop: 2 },
  logoutPill: { backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  logoutText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  heroFooter: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
    paddingTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  heroBalanceLabel: { color: '#c7d2fe', fontSize: 12 },
  heroBalance: { color: '#fff', fontSize: 26, fontWeight: '800' },
  payNowBtn: { backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12 },
  payNowText: { color: '#1e3a8a', fontWeight: '700', fontSize: 13 },
  quickGrid: { flexDirection: 'row', gap: 8 },
  quickTile: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  quickLabel: { fontSize: 12, fontWeight: '700', color: '#1e293b' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  waiverCard: { borderColor: '#a7f3d0', backgroundColor: '#ecfdf5' },
  waiverTitle: { color: '#065f46', fontWeight: '700', fontSize: 14 },
  waiverAmount: { color: '#047857', fontWeight: '800', fontSize: 18 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  approvedCount: { fontSize: 12, fontWeight: '700', color: '#059669' },
  progressTrack: { height: 8, backgroundColor: '#e2e8f0', borderRadius: 99, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#10b981', borderRadius: 99 },
  alertBox: { backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', borderRadius: 10, padding: 10 },
  alertText: { color: '#b91c1c', fontSize: 12, fontWeight: '600' },
});
