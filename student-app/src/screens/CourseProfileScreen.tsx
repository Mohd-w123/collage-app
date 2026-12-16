import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { studentApi } from '../lib/api';

export function CourseProfileScreen() {
  const [profile, setProfile] = useState<any>(null);
  const [courseInfo, setCourseInfo] = useState<any>(null);

  useEffect(() => {
    Promise.all([
      studentApi.get<{ student: any }>('/student/auth/me'),
      studentApi.get<any>('/student/masters/courses'),
    ])
      .then(([me, crs]) => {
        setProfile(me.student);
        setCourseInfo(crs);
      })
      .catch(() => {
        // Handled safely via unauthorizedHandler
      });
  }, []);

  if (!profile || !courseInfo) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Loading course &amp; profile...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.courseBanner}>
        <Text style={styles.tag}>{profile.course.admissionType}</Text>
        <Text style={styles.courseTitle}>{profile.course.name}</Text>
        <Text style={styles.courseSub}>{profile.college.name}</Text>
        <Text style={styles.courseMeta}>
          Session {profile.session.name} · Year {profile.studyYear} of {profile.course.durationYears} Year(s)
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>All Courses in {profile.college.name}</Text>
        {courseInfo.collegeCourses.map((c: any) => (
          <View key={c.id} style={styles.rowBetween}>
            <Text style={styles.rowText}>{c.name} ({c.admissionType})</Text>
            <Text style={styles.muted}>{c.durationYears} Yr(s)</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>My Profile (Read-Only)</Text>
        {[
          ['Registration No', profile.registrationNo],
          ['Name', profile.studentName],
          ['Father Name', profile.fatherName],
          ['DOB', profile.dob],
          ['Category', profile.category || '—'],
          ['Mobile', profile.studentMobile],
          ['Guardian Mobile', profile.guardianMobile || '—'],
          ['Email', profile.email || '—'],
          ['Aadhar', profile.aadharNumber],
          ['ABC / APAAR ID', profile.abcApaarId || '—'],
        ].map(([k, v]) => (
          <View key={k} style={styles.rowBetween}>
            <Text style={styles.muted}>{k}</Text>
            <Text style={styles.rowText}>{v}</Text>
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
  muted: { color: '#64748b', fontSize: 12 },
  courseBanner: { backgroundColor: '#1e3a8a', borderRadius: 18, padding: 18, gap: 6 },
  tag: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.18)',
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 99,
  },
  courseTitle: { color: '#fff', fontSize: 18, fontWeight: '700', marginTop: 4 },
  courseSub: { color: '#e0e7ff', fontSize: 13 },
  courseMeta: { color: '#c7d2fe', fontSize: 12 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  rowText: { fontSize: 12, fontWeight: '600', color: '#1e293b' },
});
