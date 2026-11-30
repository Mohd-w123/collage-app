import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useStudentAuth } from './src/context/AuthContext';
import { LoginScreen } from './src/screens/LoginScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { CourseProfileScreen } from './src/screens/CourseProfileScreen';
import { DocumentsScreen } from './src/screens/DocumentsScreen';
import { FeesScreen } from './src/screens/FeesScreen';
import { ReceiptsScreen } from './src/screens/ReceiptsScreen';

const Tab = createBottomTabNavigator();

function RootNavigator() {
  const { student, loading } = useStudentAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color="#1e3a8a" />
      </View>
    );
  }

  if (!student) {
    return <LoginScreen />;
  }

  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerStyle: { backgroundColor: '#1e3a8a' },
          headerTintColor: '#ffffff',
          tabBarActiveTintColor: '#1e3a8a',
          tabBarInactiveTintColor: '#64748b',
          tabBarIcon: ({ color, size }) => {
            const map: Record<string, keyof typeof Ionicons.glyphMap> = {
              Home: 'home',
              Course: 'school',
              Docs: 'document-text',
              Fees: 'card',
              Receipts: 'receipt',
            };
            return <Ionicons name={map[route.name] || 'ellipse'} size={size} color={color} />;
          },
        })}
      >
        <Tab.Screen name="Home" component={DashboardScreen} options={{ title: 'Dashboard' }} />
        <Tab.Screen name="Course" component={CourseProfileScreen} options={{ title: 'Course & Profile' }} />
        <Tab.Screen name="Docs" component={DocumentsScreen} options={{ title: 'Documents' }} />
        <Tab.Screen name="Fees" component={FeesScreen} options={{ title: 'Fees & UPI' }} />
        <Tab.Screen name="Receipts" component={ReceiptsScreen} options={{ title: 'Receipts' }} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
