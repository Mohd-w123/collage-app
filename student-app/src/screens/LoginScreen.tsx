import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useStudentAuth } from '../context/AuthContext';
import { DEFAULT_API_URL, getApiUrl, setCustomApiUrl, studentApi } from '../lib/api';

export function LoginScreen() {
  const { login } = useStudentAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showServerModal, setShowServerModal] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(DEFAULT_API_URL);

  useEffect(() => {
    getApiUrl().then(setServerUrlInput).catch(() => { });
  }, []);

  async function handleSaveServerUrl() {
    await setCustomApiUrl(serverUrlInput);
    const active = await getApiUrl();
    setServerUrlInput(active);
    setShowServerModal(false);
    Alert.alert('Server Updated', `API URL set to:\n${active}`);
  }

  async function handleLogin() {
    if (!identifier.trim() || !password) {
      Alert.alert('Missing fields', 'Enter your Registration No (or Email) and Password.');
      return;
    }
    setBusy(true);
    try {
      await login(identifier.trim(), password);
    } catch (err) {
      Alert.alert('Login Failed', err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  }

  async function handleForgot() {
    if (!identifier.trim()) {
      Alert.alert('Enter ID or Email', 'Enter your Registration No or Email first.');
      return;
    }
    setBusy(true);
    try {
      const res = await studentApi.post<{ message: string }>('/student/auth/forgot-password', {
        identifier: identifier.trim(),
      });
      Alert.alert('Check Your Email', res.message);
      setForgotMode(false);
    } catch (err) {
      Alert.alert('Request Failed', err instanceof Error ? err.message : 'Unable to send reset email');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <TouchableOpacity
            onPress={() => setShowServerModal(true)}
            style={styles.gearBtn}
            accessibilityLabel="Server API Settings"
          >
            <Ionicons name="settings-outline" size={18} color="#e0e7ff" />
          </TouchableOpacity>
          <View style={styles.logoWrap}>
            <Image source={require('../../assets/logo.png')} style={styles.logo} resizeMode="contain" />
          </View>
          <Text style={styles.heroTitle}>New Indian Campus</Text>
          <Text style={styles.heroSub}>Official Student Portal</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{forgotMode ? 'Reset Password via Email' : 'Student Sign In'}</Text>
          <Text style={styles.cardHint}>
            {forgotMode
              ? 'We will send a clickable password reset link to your college-registered email.'
              : 'Use the Registration No / Email provided by your college admin.'}
          </Text>

          <Text style={styles.label}>Registration No or Email*</Text>
          <TextInput
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="e.g. NIPC-2025-EE-001"
            style={styles.input}
          />

          {!forgotMode && (
            <>
              <Text style={styles.label}>Password*</Text>
              <View style={styles.passwordWrap}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Enter your password"
                  style={styles.passwordInput}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={styles.eyeBtn}
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                >
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#64748b" />
                </TouchableOpacity>
              </View>
            </>
          )}

          <TouchableOpacity
            style={styles.primaryBtn}
            disabled={busy}
            onPress={forgotMode ? handleForgot : handleLogin}
          >
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>{forgotMode ? 'Send Reset Link' : 'Sign In'}</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setForgotMode(!forgotMode)} style={styles.linkBtn}>
            <Text style={styles.linkText}>
              {forgotMode ? '← Back to Login' : 'Forgot / Set Password via Email Link'}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.footerNote}>
          Self-registration is disabled. Contact your college office if your account is inactive.
        </Text>
      </ScrollView>

      <Modal visible={showServerModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>Backend API Server URL</Text>
            <Text style={styles.cardHint}>
              Use your Mac LAN IP on Wi-Fi (e.g. http://192.168.1.36:5000/api) or your live HTTPS API URL.
            </Text>
            <TextInput
              value={serverUrlInput}
              onChangeText={setServerUrlInput}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setShowServerModal(false)}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleSaveServerUrl} style={styles.saveBtn}>
                <Text style={styles.primaryBtnText}>Save URL</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f1f5f9' },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  hero: {
    backgroundColor: '#1e3a8a',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  gearBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    padding: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  logoWrap: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#ffffff',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  logo: { width: '100%', height: '100%', borderRadius: 37 },
  heroTitle: { color: '#fff', fontSize: 20, fontWeight: '700' },
  heroSub: { color: '#c7d2fe', fontSize: 12, marginTop: 4 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  cardHint: { fontSize: 12, color: '#64748b', marginTop: 4, marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '600', color: '#334155', marginBottom: 6, marginTop: 8 },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  eyeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    gap: 10,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 8,
  },
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  secondaryBtnText: { color: '#334155', fontWeight: '600', fontSize: 13 },
  saveBtn: {
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtn: {
    backgroundColor: '#1e3a8a',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 18,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  linkBtn: { marginTop: 14, alignItems: 'center' },
  linkText: { color: '#4338ca', fontWeight: '600', fontSize: 13 },
  footerNote: { textAlign: 'center', fontSize: 12, color: '#64748b', marginTop: 16 },
});
