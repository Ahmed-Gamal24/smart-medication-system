import { UserFacingError } from '../core/client';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useApp } from '../AppContext';
import { Button, Card, Copy, Field, Page, styles, useAction } from '../components/ui';

export function AuthScreen() {
  const { api, t, language, setLanguage } = useApp();
  const { busy, run } = useAction();
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login'),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [name, setName] = useState(''),
    [role, setRole] = useState<'patient' | 'doctor' | 'caregiver'>('patient');
  const submit = () =>
    run(async () => {
      if (
        !email.trim() ||
        (mode !== 'forgot' && !password) ||
        (mode === 'register' && !name.trim())
      )
        throw new UserFacingError(t('completeFields'));
      if (mode === 'forgot') {
        await api.publicRequest('/auth/forgot-password', { email: email.trim() });
        Alert.alert(t('done'), t('genericEmail'));
        return;
      }
      await api.authenticate(
        mode === 'login' ? '/auth/login' : '/auth/register',
        mode === 'login'
          ? { email: email.trim(), password }
          : {
              fullName: name.trim(),
              email: email.trim(),
              password,
              role,
              preferredLanguage: language,
            },
      );
      setPassword('');
    });
  return (
    <Page>
      <Copy heading>
        {mode === 'register' ? t('createAccount') : mode === 'forgot' ? t('forgot') : t('welcome')}
      </Copy>
      <Copy muted>{t('tagline')}</Copy>
      <Card>
        {mode === 'register' && (
          <>
            <Field
              label={t('fullName')}
              value={name}
              onChangeText={setName}
              autoComplete="name"
              maxLength={255}
            />
            <Copy>{t('chooseRole')}</Copy>
            <View style={styles.row}>
              {(['patient', 'doctor', 'caregiver'] as const).map((value) => (
                <Button
                  key={value}
                  title={value === 'doctor' ? (language === 'ar' ? 'طبيب' : 'Doctor') : t(value)}
                  secondary={role !== value}
                  onPress={() => setRole(value)}
                />
              ))}
            </View>
            {role === 'doctor' && <Copy muted>{t('doctorRegisterHint')}</Copy>}
          </>
        )}
        <Field
          label={t('email')}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoComplete="email"
          maxLength={255}
        />
        {mode !== 'forgot' && (
          <Field
            label={t('password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            maxLength={72}
          />
        )}
        {mode !== 'forgot' && (
          <Button
            quiet
            title={
              language === 'ar'
                ? showPassword
                  ? 'إخفاء كلمة المرور'
                  : 'إظهار كلمة المرور'
                : showPassword
                  ? 'Hide password'
                  : 'Show password'
            }
            onPress={() => setShowPassword((value) => !value)}
          />
        )}
        {mode === 'register' && (
          <Copy muted>
            {language === 'ar'
              ? 'كلمة المرور ٨ أحرف على الأقل. الأحرف العربية قد تصل للحد الأقصى أسرع.'
              : 'Use at least 8 characters, up to 72 UTF-8 bytes.'}
          </Copy>
        )}
        <Button
          title={
            busy
              ? t('loading')
              : mode === 'register'
                ? t('createAccount')
                : mode === 'forgot'
                  ? t('sendLink')
                  : t('signIn')
          }
          disabled={busy}
          onPress={submit}
        />
        {mode === 'login' && (
          <Button
            secondary
            title={t('forgot')}
            onPress={() => {
              setPassword('');
              setMode('forgot');
            }}
          />
        )}
      </Card>
      <Button
        secondary
        title={mode === 'login' ? t('needAccount') : t('haveAccount')}
        onPress={() => {
          setPassword('');
          setMode(mode === 'login' ? 'register' : 'login');
        }}
      />
      <Button
        secondary
        title={language === 'en' ? t('arabic') : t('english')}
        onPress={() => run(() => setLanguage(language === 'en' ? 'ar' : 'en'))}
      />
    </Page>
  );
}
