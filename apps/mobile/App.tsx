import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { API_URL, checkApiHealth, createChild, getChildren, logIn, logOut, signUp, type AuthResult, type Child } from './src/lib/api';
import { clearSession, loadSession, saveSession } from './src/features/auth/session';

export default function App() {
  const [connection, setConnection] = useState('API connection has not been checked.');
  const [checking, setChecking] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [parentEmail, setParentEmail] = useState<string | null>(null);
  const [children, setChildren] = useState<Child[]>([]);
  const [restoringSession, setRestoringSession] = useState(true);
  const [isLogin, setIsLogin] = useState(false);
  const [childName, setChildName] = useState('');
  const [childMessage, setChildMessage] = useState('');

  const restoreAuthenticatedSession = async (savedSession: AuthResult) => {
    setSessionToken(savedSession.session.token);
    setParentEmail(savedSession.user.email);
    try {
      setChildren(await getChildren(savedSession.session.token));
    } catch {
      await clearSession();
      setSessionToken(null);
      setParentEmail(null);
      setAuthMessage('Your session has expired. Please sign in again.');
    }
  };

  useEffect(() => {
    void (async () => {
      const savedSession = await loadSession();
      if (savedSession) await restoreAuthenticatedSession(savedSession);
      setRestoringSession(false);
    })();
  }, []);

  const handleCheckConnection = async () => {
    setChecking(true);
    try {
      const result = await checkApiHealth();
      setConnection(`API is ${result.status}. Mobile and backend are connected.`);
    } catch {
      setConnection(`Could not reach ${API_URL}. Check the deployed Worker or set EXPO_PUBLIC_API_URL.`);
    } finally {
      setChecking(false);
    }
  };

  const handleAuthentication = async () => {
    setChecking(true);
    try {
      const result = isLogin ? await logIn(email, password) : await signUp(email, password);
      await saveSession(result);
      await restoreAuthenticatedSession(result);
      setPassword('');
      setAuthMessage(isLogin ? `Welcome back, ${result.user.email}.` : `Account created for ${result.user.email}.`);
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : 'Could not create account');
    } finally {
      setChecking(false);
    }
  };

  const handleCreateChild = async () => {
    if (!sessionToken) return;
    setChecking(true);
    try {
      const child = await createChild(sessionToken, { name: childName });
      setChildren((current) => [...current, child as Child]);
      setChildName('');
      setChildMessage(`${child.name}'s profile is saved. Next: personalized coaching.`);
    } catch (error) {
      setChildMessage(error instanceof Error ? error.message : 'Could not save child profile');
    } finally {
      setChecking(false);
    }
  };

  const handleLogout = async () => {
    if (sessionToken) await logOut(sessionToken);
    await clearSession();
    setSessionToken(null);
    setParentEmail(null);
    setChildren([]);
    setAuthMessage('You have been signed out.');
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
      <View style={styles.content}>
        <View style={styles.mark}>
          <Text style={styles.markText}>R</Text>
        </View>
        <Text style={styles.eyebrow}>RAISE SAFE</Text>
        <Text style={styles.title}>Parenting support that remembers your child.</Text>
        <Text style={styles.body}>
          Practical, compassionate guidance for everyday moments. Raise Safe is a coach, not a diagnostic or monitoring tool.
        </Text>
      </View>
      <View style={styles.footer}>
        {restoringSession ? <Text style={styles.connection}>Restoring your secure session…</Text> : !sessionToken ? (
          <>
            <TextInput accessibilityLabel="Email" autoCapitalize="none" keyboardType="email-address" onChangeText={setEmail} placeholder="Your email" style={styles.input} value={email} />
            <TextInput accessibilityLabel="Password" onChangeText={setPassword} placeholder="Password (10+ characters)" secureTextEntry style={styles.input} value={password} />
            <Pressable accessibilityRole="button" style={styles.button} onPress={handleAuthentication} disabled={checking}>
              <Text style={styles.buttonText}>{checking ? 'Connecting…' : isLogin ? 'Sign in' : 'Create account'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setIsLogin((current) => !current)}>
              <Text style={styles.secondaryAction}>{isLogin ? 'Need an account? Create one' : 'Already have an account? Sign in'}</Text>
            </Pressable>
            {authMessage ? <Text style={styles.connection}>{authMessage}</Text> : null}
          </>
        ) : (
          <>
            <Text style={styles.stepTitle}>Welcome, {parentEmail}</Text>
            <Text style={styles.stepBody}>You can add more children anytime. This helps the coach give relevant guidance.</Text>
            {children.length > 0 ? (
              <View style={styles.childList}>
                <Text style={styles.childListTitle}>Your children</Text>
                {children.map((child) => <Text key={child.id} style={styles.childName}>• {child.name}</Text>)}
              </View>
            ) : null}
            <TextInput accessibilityLabel="Child name" onChangeText={setChildName} placeholder="Child's name" style={styles.input} value={childName} />
            <Pressable accessibilityRole="button" style={styles.button} onPress={handleCreateChild} disabled={checking || !childName.trim()}>
              <Text style={styles.buttonText}>{checking ? 'Saving…' : 'Save child profile'}</Text>
            </Pressable>
            {childMessage ? <Text style={styles.connection}>{childMessage}</Text> : null}
            <Pressable accessibilityRole="button" onPress={handleLogout}>
              <Text style={styles.secondaryAction}>Sign out</Text>
            </Pressable>
          </>
        )}
        <Pressable accessibilityRole="button" onPress={handleCheckConnection} disabled={checking}>
          <Text style={styles.secondaryAction}>Check API connection</Text>
        </Pressable>
        <Text style={styles.connection}>{connection}</Text>
        <Text style={styles.support}>Talk to a human is always available.</Text>
      </View>
      </ScrollView>
      <StatusBar style="dark" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    backgroundColor: '#F7F4EE',
    paddingHorizontal: 24,
    paddingVertical: 28,
  },
  content: {
    justifyContent: 'center',
    paddingTop: 28,
  },
  mark: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#234E52',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
  markText: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '700',
  },
  eyebrow: {
    color: '#537276',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.8,
    marginBottom: 14,
  },
  title: {
    color: '#16383B',
    fontSize: 34,
    fontWeight: '700',
    lineHeight: 42,
    letterSpacing: -0.5,
  },
  body: {
    color: '#4A5F61',
    fontSize: 17,
    lineHeight: 26,
    marginTop: 18,
  },
  footer: {
    gap: 16,
    paddingVertical: 28,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  button: {
    alignItems: 'center',
    borderRadius: 14,
    backgroundColor: '#234E52',
    paddingVertical: 17,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D9E1DE',
    borderRadius: 12,
    borderWidth: 1,
    color: '#16383B',
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  secondaryAction: {
    color: '#234E52',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  stepTitle: {
    color: '#16383B',
    fontSize: 20,
    fontWeight: '700',
  },
  stepBody: {
    color: '#4A5F61',
    fontSize: 14,
    lineHeight: 20,
  },
  support: {
    color: '#537276',
    fontSize: 13,
    textAlign: 'center',
  },
  connection: {
    color: '#537276',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  childList: {
    backgroundColor: '#EEF3F1',
    borderRadius: 12,
    gap: 5,
    padding: 14,
  },
  childListTitle: {
    color: '#16383B',
    fontWeight: '700',
  },
  childName: {
    color: '#4A5F61',
  },
});
