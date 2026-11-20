import React from 'react';
import { View } from 'react-native';
import { useApp } from '../AppContext';
import { Button, Card, Copy, MenuRow, Page, Notice, palette, useWords } from '../components/ui';
import type { Navigate } from '../core/navigation';
export function SpaceScreen({ navigate }: { navigate: Navigate }) {
  const { user, session } = useApp(),
    w = useWords();
  return (
    <Page>
      <Copy heading>{w('My space', 'حسابي')}</Copy>
      <Card>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 24,
            backgroundColor: palette.soft,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <Copy heading style={{ color: palette.accent }}>
            {user?.fullName?.slice(0, 1) || '•'}
          </Copy>
        </View>
        <Copy bold>{user?.fullName}</Copy>
        <Copy muted>{w('Your information, your choice', 'بياناتك ومشاركتها بإيدك')}</Copy>
      </Card>
      {session?.role === 'patient' && (
        <Button
          icon="qr"
          title={w('My sharing QR', 'رمز المشاركة الخاص بي')}
          onPress={() => navigate('patient-code')}
        />
      )}
      {session?.role === 'doctor_pending' && (
        <Notice>
          {w(
            'Open Doctor account to verify your email, send your details and follow the review.',
            'افتح حساب الطبيب لتأكيد بريدك وإرسال بياناتك ومتابعة المراجعة.',
          )}
        </Notice>
      )}
      <View style={{ borderRadius: 22, overflow: 'hidden' }}>
        {session?.role === 'doctor' && (
          <MenuRow
            icon="pin"
            title={w('My clinics and public profile', 'عياداتي وملفي العام')}
            detail={w(
              'Branches, visiting hours and search visibility',
              'الفروع والمواعيد والظهور في البحث',
            )}
            onPress={() => navigate('clinics')}
          />
        )}
        {session?.role === 'doctor_pending' && (
          <MenuRow
            icon="shield"
            title={w('Doctor account', 'حساب الطبيب')}
            onPress={() => navigate('professional')}
          />
        )}
        {session?.role === 'patient' && (
          <>
            <MenuRow
              icon="person"
              title={w('My health information', 'بياناتي الصحية')}
              onPress={() => navigate('profile')}
            />
            <MenuRow
              icon="file"
              title={w('My prescriptions and record', 'روشتاتي وسجلي العلاجي')}
              detail={w(
                'Prescriptions, visits and past treatment',
                'روشتاتي وزياراتي والعلاجات السابقة',
              )}
              onPress={() => navigate('record')}
            />
            <MenuRow
              icon="people"
              title={w('Doctors and family', 'الأطباء والعائلة')}
              detail={w('Choose who can see your record', 'تحكّم في مشاركة سجلك')}
              onPress={() => navigate('team')}
            />
            <MenuRow
              icon="clock"
              title={w('Dose history', 'سجل الجرعات')}
              onPress={() => navigate('history')}
            />
          </>
        )}
        <MenuRow
          icon="settings"
          title={w('Settings', 'الإعدادات')}
          detail={w('Language, reminders and account', 'اللغة والتذكيرات والحساب')}
          onPress={() => navigate('settings')}
        />
        <MenuRow icon="help" title={w('Help', 'المساعدة')} onPress={() => navigate('help')} />
      </View>
    </Page>
  );
}
