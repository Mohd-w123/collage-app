import React, { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { API_URL, getStudentToken, studentApi } from '../lib/api';

export function DocumentsScreen() {
  const [checklist, setChecklist] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await studentApi.get<{ checklist: any[] }>('/student/documents');
      setChecklist(res.checklist);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function uploadFile(documentTypeId: string, uri: string, name: string, mimeType: string) {
    const token = await getStudentToken();
    const formData = new FormData();
    formData.append('file', { uri, name, type: mimeType } as unknown as Blob);

    const res = await fetch(`${API_URL}/student/documents/${documentTypeId}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Upload failed');
    }
    Alert.alert('Uploaded', 'Document submitted for admin verification.');
    await load();
  }

  async function pickPdf(documentTypeId: string) {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/jpeg', 'image/png'],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    try {
      await uploadFile(documentTypeId, asset.uri, asset.name, asset.mimeType || 'application/pdf');
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof Error ? err.message : 'Unable to upload');
    }
  }

  async function pickImage(documentTypeId: string) {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    try {
      await uploadFile(documentTypeId, asset.uri, asset.fileName || 'document.jpg', asset.mimeType || 'image/jpeg');
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof Error ? err.message : 'Unable to upload');
    }
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
    >
      <Text style={styles.heading}>Required Documents</Text>
      <Text style={styles.sub}>Supported formats: PDF, JPG, PNG (Max 3 MB)</Text>

      {checklist.map((item) => {
        const status = item.submission?.status || 'NOT_UPLOADED';
        const canUpload = status === 'NOT_UPLOADED' || status === 'REJECTED' || status === 'PENDING';

        return (
          <View key={item.documentTypeId} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.docName}>
                {item.name} {item.isMandatory ? '*' : '(Optional)'}
              </Text>
              <Text
                style={[
                  styles.statusBadge,
                  status === 'APPROVED' && styles.approved,
                  status === 'REJECTED' && styles.rejected,
                  status === 'PENDING' && styles.pending,
                ]}
              >
                {status.replace('_', ' ')}
              </Text>
            </View>

            {item.submission?.adminRemarks && (
              <View style={styles.remarkBox}>
                <Text style={styles.remarkText}>Admin Remark: {item.submission.adminRemarks}</Text>
              </View>
            )}

            {canUpload && (
              <View style={styles.btnRow}>
                <TouchableOpacity style={styles.uploadBtn} onPress={() => pickPdf(item.documentTypeId)}>
                  <Text style={styles.uploadBtnText}>{status === 'REJECTED' ? 'Re-upload PDF/File' : 'Choose PDF / File'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.photoBtn} onPress={() => pickImage(item.documentTypeId)}>
                  <Text style={styles.photoBtnText}>Photo (JPG/PNG)</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, gap: 12 },
  heading: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  sub: { fontSize: 12, color: '#64748b', marginBottom: 4 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  docName: { fontSize: 14, fontWeight: '700', color: '#1e293b', flex: 1 },
  statusBadge: { fontSize: 11, fontWeight: '700', color: '#475569', backgroundColor: '#f1f5f9', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  approved: { color: '#047857', backgroundColor: '#d1fae5' },
  rejected: { color: '#be123c', backgroundColor: '#ffe4e6' },
  pending: { color: '#b45309', backgroundColor: '#fef3c7' },
  remarkBox: { backgroundColor: '#fef2f2', padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#fecaca' },
  remarkText: { color: '#991b1b', fontSize: 12 },
  btnRow: { flexDirection: 'row', gap: 8 },
  uploadBtn: { flex: 1, backgroundColor: '#1e3a8a', paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  uploadBtnText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  photoBtn: { flex: 1, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  photoBtnText: { color: '#1e293b', fontWeight: '600', fontSize: 12 },
});
