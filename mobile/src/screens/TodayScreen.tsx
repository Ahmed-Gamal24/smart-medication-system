import { OfflineNotice } from '../components/OfflineNotice';
import React, { useEffect, useState } from 'react';
import { Alert, AppState, Pressable, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useApp } from '../AppContext';
import {
  Button,
  Busy,
  Card,
  Copy,
  Empty,
  MenuRow,
  Notice,
  Page,
  StatusBadge,
  palette,
  useAction,
  useWords,
} from '../components/ui';
import { Icon } from '../design/icons';
import { useResource } from '../components/useResource';
import { ApiError } from '../core/client';
import { displayDate, localDate } from '../core/dates';
import { groupDoses } from '../core/product';
import { matchesConfirmation } from '../core/alarmConfirmations';
import type { Navigate } from '../core/navigation';
import type { Occurrence, PatientProfile, QueuedConfirmation } from '../core/types';
export function TodayScreen({ navigate }: { navigate: Navigate }) {
  const {
      api,
      queue,
      session,
      user,
      t,
      language,
      report,
      refreshReminders,
      syncConfirmations,
      confirmationRevision,
    } = useApp(),
    w = useWords(),
    { busy, run } = useAction();
  const [queued, setQueued] = useState<QueuedConfirmation[]>([]),
    [expanded, setExpanded] = useState(false);
  const [, tick] = useState(0);
  const target = session!.userId;
  const profiles = useResource<PatientProfile>('/patients/by-user/' + target);
  const timezone = profiles.data?.timezone || 'Africa/Cairo',
    today = localDate(new Date(), timezone);
  const ready =
    !!profiles.data || (profiles.error instanceof ApiError && profiles.error.status === 404);
  const doses = useResource<Occurrence[]>(
    ready ? `/api/dose-occurrences?patientId=${target}&from=${today}&to=${today}` : null,
  );
  const syncQueue = async () => {
    const owner = target,
      epoch = api.epoch();
    await syncConfirmations();
    if (api.current()?.userId === owner && api.epoch() === epoch) {
      setQueued(await queue.list(owner));
      doses.reload();
      await refreshReminders();
    }
  };
  useEffect(() => {
    let active = true;
    queue
      .list(target)
      .then((items) => {
        if (active) {
          setQueued(items);
          doses.reload();
        }
      })
      .catch(report);
    return () => {
      active = false;
    };
  }, [target, confirmationRevision]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick((n) => n + 1);
    });
    const timer = setInterval(() => tick((n) => n + 1), 60000);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [target]);
  const record = (dose: Occurrence, status: 'taken' | 'skipped') =>
    run(async () => {
      const epoch = api.epoch();
      await queue.enqueue(target, {
        occurrenceId: dose.id,
        body: {
          eventId: Crypto.randomUUID(),
          status,
          ...(status === 'taken' ? { takenAt: new Date().toISOString() } : {}),
        },
        createdAt: new Date().toISOString(),
      });
      if (api.epoch() !== epoch) return;
      setQueued(await queue.list(target));
      await syncQueue();
    });
  const discard = (entry: QueuedConfirmation) =>
    Alert.alert(t('reviewTitle'), t('reviewBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('discard'),
        style: 'destructive',
        onPress: () =>
          run(async () => {
            await queue.remove(target, entry.body.eventId);
            setQueued(await queue.list(target));
            doses.reload();
          }),
      },
    ]);
  const groups = groupDoses(doses.data || [], queued);
  const time = (dose: Occurrence) =>
    new Date(dose.scheduledAt).toLocaleTimeString(language, {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: dose.timezone,
    });
  const doseCard = (dose: Occurrence, action = false, primary = false) => {
    const pending = queued.find((item) => matchesConfirmation(item, dose));
    return (
      <Card
        key={dose.id}
        style={
          primary
            ? {
                backgroundColor: palette.accentDark,
                borderColor: palette.accentDark,
                padding: 22,
                gap: 16,
              }
            : undefined
        }
      >
        <View
          style={{
            flexDirection: language === 'ar' ? 'row-reverse' : 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <Copy
            bold
            style={{ color: primary ? palette.white : palette.accent, fontSize: primary ? 38 : 25 }}
          >
            {time(dose)}
          </Copy>
          {action && (
            <Pressable
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={w('Dose options', 'خيارات الجرعة')}
              style={{
                minWidth: 48,
                minHeight: 48,
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onPress={() =>
                Alert.alert(
                  dose.drugName,
                  w('Choose an action for this dose.', 'اختار الإجراء الخاص بالجرعة دي.'),
                  [
                    { text: t('cancel'), style: 'cancel' },
                    {
                      text: w('Medicine instructions', 'تعليمات الدواء'),
                      onPress: () =>
                        navigate('medicine', {
                          prescriptionId: dose.prescriptionId,
                          medicationId: dose.medicationId,
                        }),
                    },
                    {
                      text: t('doseSkipped'),
                      onPress: () =>
                        Alert.alert(
                          t('doseSkipped'),
                          w(
                            'This records that you did not take this dose.',
                            'ده هيسجّل إنك لم تتناول الجرعة دي.',
                          ),
                          [
                            { text: t('cancel'), style: 'cancel' },
                            { text: t('record'), onPress: () => record(dose, 'skipped') },
                          ],
                        ),
                    },
                  ],
                )
              }
            >
              <Icon name="more" color={primary ? palette.white : palette.accent} />
            </Pressable>
          )}
        </View>
        <Copy muted style={primary ? { color: palette.white } : undefined}>
          {w('Medicine name', 'اسم الدواء')}
        </Copy>
        <Copy heading style={primary ? { color: palette.white } : { fontSize: 22 }}>
          {dose.drugName}
        </Copy>
        <Copy bold style={primary ? { color: palette.white } : undefined}>
          {w('Dosage: ', 'الجرعة: ')}
          {dose.dosage}
        </Copy>
        {dose.instructions && (
          <Copy style={primary ? { color: palette.white } : undefined}>{dose.instructions}</Copy>
        )}
        <StatusBadge
          status={dose.status}
          label={
            pending
              ? pending.body.status === 'taken'
                ? w('Taken · waiting to sync', 'تم التناول · في انتظار الإرسال')
                : w('Not taken · waiting to sync', 'لم يتم التناول · في انتظار الإرسال')
              : t(dose.status)
          }
        />
        {action && (
          <>
            <Button
              icon="check"
              light={primary}
              title={t('doseTaken')}
              onPress={() => record(dose, 'taken')}
              disabled={busy}
            />
          </>
        )}
        {!action && (
          <>
            <Button
              secondary={primary}
              quiet={!primary}
              title={w('Medicine instructions', 'تعليمات الدواء')}
              onPress={() =>
                navigate('medicine', {
                  prescriptionId: dose.prescriptionId,
                  medicationId: dose.medicationId,
                })
              }
            />
          </>
        )}
      </Card>
    );
  };
  return (
    <Page>
      {(doses.offline || profiles.offline) && (
        <OfflineNotice savedAt={doses.savedAt || profiles.savedAt} />
      )}
      <Copy muted>
        {w('Hello', 'أهلًا')} {user?.fullName?.split(' ')[0] || ''}
      </Copy>
      <Copy heading>{w('A little care, every day.', 'يومك، خطوة بخطوة.')}</Copy>
      <Copy muted>
        {displayDate(today, language)} · {timezone}
      </Copy>
      {!(user?.emailVerified ?? session?.emailVerified) && (
        <Notice tone="warning">{t('verifyBody')}</Notice>
      )}
      {ready && !profiles.data && (
        <Empty
          title={w('Set your treatment timezone', 'حدّد التوقيت الخاص بعلاجك')}
          body={w('This keeps your dose times correct.', 'عشان مواعيد جرعاتك تفضل مظبوطة.')}
          action={w('Set up my profile', 'إعداد بياناتي')}
          onPress={() => navigate('profile')}
        />
      )}
      {queued.length > 0 && (
        <Card style={{ backgroundColor: palette.warningSoft }}>
          <Copy bold>
            {w('Saved on this phone · waiting to sync', 'محفوظ على الموبايل · في انتظار الإرسال')} (
            {queued.length})
          </Copy>
          <Copy muted>
            {w(
              'These records are not in the shared history yet. Do not take another dose because sending failed.',
              'التأكيدات دي لسه ما ظهرتش في السجل المشترك. ما تاخدش جرعة تانية بسبب فشل الإرسال.',
            )}
          </Copy>
          {queued.map((entry) => (
            <View key={entry.body.eventId} style={{ gap: 8 }}>
              <Copy muted>
                {new Date(entry.createdAt).toLocaleString(language)} ·{' '}
                {entry.body.status === 'taken'
                  ? w('Taken', 'تم التناول')
                  : w('Not taken', 'لم يتم التناول')}
              </Copy>
              {entry.failureStatus && (
                <Button secondary title={t('reviewTitle')} onPress={() => discard(entry)} />
              )}
            </View>
          ))}
          <Button secondary title={t('sync')} onPress={() => run(syncQueue)} disabled={busy} />
        </Card>
      )}
      {(profiles.loading || doses.loading) && <Busy />}
      {!!profiles.error && !ready && (
        <Empty title={t('connection')} action={t('tryAgain')} onPress={profiles.reload} />
      )}
      {!!doses.error && (
        <Empty
          title={t('connection')}
          body={w(
            'Saved local alarms keep working. You can read saved medicines and prescriptions in My medicines; reconnect to refresh today’s shared dose history.',
            'المنبهات المحلية المحفوظة مستمرة. تقدر تشوف أدويتك وروشتاتك في «أدويتي»، واتصل بالإنترنت لتحديث سجل جرعات النهارده.',
          )}
          action={t('tryAgain')}
          onPress={doses.reload}
        />
      )}
      {doses.data?.length === 0 && (
        <Empty
          title={w('No scheduled doses today', 'مفيش جرعات محددة النهارده')}
          body={w(
            'Your doctor’s prescriptions stay in My medicines → My prescriptions. Open ⋮ there to choose reminders, or add your own medicine.',
            'روشتات الطبيب موجودة في أدويتي ← روشتاتي. افتح ⋮ لاختيار التذكيرات، أو أضف دواءك بنفسك.',
          )}
          action={w('View or add my medicines', 'عرض أدويتي أو إضافة دواء')}
          onPress={() => navigate('treatment')}
        />
      )}
      {groups.due.length > 0 && (
        <>
          <Copy bold>{w('Ready to record', 'جرعات يمكن تسجيلها')}</Copy>
          {groups.due.map((dose, i) => doseCard(dose, true, i === 0))}
        </>
      )}
      {doses.data && doses.data.length > 0 && !groups.due.length && (
        <Notice tone="success">
          {groups.upcoming.length
            ? w(
                'No doses to record now. Your next times are below.',
                'مفيش جرعات محتاجة تسجيل دلوقتي. المواعيد القادمة تحت.',
              )
            : w(
                'You have no doses waiting to be recorded today.',
                'مفيش جرعات في انتظار تسجيلها النهارده.',
              )}
        </Notice>
      )}
      {groups.upcoming.length > 0 && (
        <>
          <Copy bold>{w('Next today', 'باقي مواعيد النهارده')}</Copy>
          {groups.upcoming.map((dose) => doseCard(dose))}
        </>
      )}
      {groups.recorded.length > 0 && (
        <>
          <Button
            quiet
            expanded={expanded}
            title={w('Recorded today', 'المسجّل النهارده') + ' · ' + groups.recorded.length}
            onPress={() => setExpanded(!expanded)}
          />
          {expanded && groups.recorded.map((dose) => doseCard(dose))}
        </>
      )}
      {doses.data && doses.data.length >= 500 && (
        <Notice tone="warning">{t('historyLimit')}</Notice>
      )}
      <MenuRow
        icon="qr"
        title={w('My sharing QR', 'رمز المشاركة الخاص بي')}
        detail={w('Show it to your doctor or caregiver', 'اعرضه لطبيبك أو مرافقك')}
        onPress={() => navigate('patient-code')}
      />
      <MenuRow
        icon="clock"
        title={w('My dose history', 'سجل جرعاتي')}
        onPress={() => navigate('history')}
      />
      <Button quiet title={t('refresh')} onPress={() => run(syncQueue)} disabled={busy} />
    </Page>
  );
}
