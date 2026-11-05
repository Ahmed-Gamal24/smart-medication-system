import React, { useEffect, useRef, useState } from 'react';
import { type ScrollViewInstance, View } from 'react-native';
import { useApp } from '../AppContext';
import {
  Button,
  Busy,
  Card,
  Choices,
  Copy,
  Empty,
  MenuRow,
  Notice,
  Page,
  Row,
  StatusBadge,
  palette,
  useWords,
} from '../components/ui';
import { useResource } from '../components/useResource';
import { ApiError } from '../core/client';
import { displayDate, localDate } from '../core/dates';
import { doseFilters, filterHistory, historyWindow, type DoseFilter } from '../core/history';
import { countsSummary } from '../core/product';
import type { Navigate, RouteParams } from '../core/navigation';
import type { DoseCounts, DoseReport, Occurrence, PatientProfile } from '../core/types';
export function HistoryScreen({
  navigate,
  patientId,
  patientName,
}: RouteParams & { navigate: Navigate }) {
  const { session, t, language } = useApp(),
    w = useWords();
  const [page, setPage] = useState(0),
    [selected, setSelected] = useState(''),
    [filter, setFilter] = useState<DoseFilter>('all'),
    [course, setCourse] = useState<string | null>(null),
    [explain, setExplain] = useState(false),
    [details, setDetails] = useState(false);
  const pageRef = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    pageRef.current?.scrollTo({ y: 0, animated: false });
  }, [details, selected, page, course]);
  const target = patientId || (session?.role === 'patient' ? session.userId : null);
  const profile = useResource<PatientProfile>(target ? '/patients/by-user/' + target : null);
  const timezone = profile.data?.timezone || 'Africa/Cairo',
    ready = !!profile.data || (profile.error instanceof ApiError && profile.error.status === 404);
  const window = historyWindow(localDate(new Date(), timezone), page);
  const date = window.days.includes(selected) ? selected : window.to;
  const report = useResource<DoseReport>(
    target && ready
      ? `/api/dose-report?patientId=${target}&from=${window.from}&to=${window.to}`
      : null,
  );
  const day = useResource<Occurrence[]>(
    target && ready ? `/api/dose-occurrences?patientId=${target}&from=${date}&to=${date}` : null,
    report.revision,
  );
  const visible = filterHistory(day.data || [], filter).filter(
    (dose) => !course || dose.medicationId === course,
  );
  const context = { patientId: target || undefined, patientName };
  const counts = (value: DoseCounts) => {
    const s = countsSummary(value);
    return `${s.confirmed} / ${s.evaluated} · ${s.percentage === null ? '—' : s.percentage + '%'}`;
  };
  return (
    <Page scrollRef={pageRef}>
      <Copy heading>{w('Dose report', 'تقرير الجرعات')}</Copy>
      {patientName && <Copy bold>{patientName}</Copy>}
      <Copy>
        {displayDate(window.from, language)} — {displayDate(window.to, language)}
      </Copy>
      <Copy muted>{timezone}</Copy>
      <Row>
        <View style={{ flex: 1 }}>
          <Button
            secondary
            title={t('previousWeek')}
            disabled={page === 3}
            onPress={() => {
              setPage(page + 1);
              setSelected('');
              setCourse(null);
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            secondary
            title={t('nextWeek')}
            disabled={page === 0}
            onPress={() => {
              setPage(page - 1);
              setSelected('');
              setCourse(null);
            }}
          />
        </View>
      </Row>
      {(profile.loading || report.loading) && <Busy />}
      {((!!profile.error && !ready) || !!report.error) && (
        <Empty
          title={t('connection')}
          action={t('tryAgain')}
          onPress={() => {
            profile.reload();
            report.reload();
          }}
        />
      )}
      {report.data && !details && (
        <>
          <Card style={{ borderTopWidth: 4, borderTopColor: palette.accent }}>
            <Copy heading>
              {report.data.summary.taken + report.data.summary.late} {w('of', 'من')}{' '}
              {report.data.summary.evaluated}
            </Copy>
            <Copy bold>{w('Recorded as taken', 'جرعات مسجّلة كتم تناولها')}</Copy>
            <Copy style={{ fontSize: 30, color: palette.accent }} bold>
              {report.data.summary.confirmedPercentage === null
                ? '—'
                : report.data.summary.confirmedPercentage + '%'}
            </Copy>
            {report.data.summary.confirmedPercentage === null && (
              <Copy muted>
                {w(
                  'No evaluated doses in this period.',
                  'لا توجد جرعات قابلة للتقييم في الفترة دي.',
                )}
              </Copy>
            )}
            {(['taken', 'late', 'missed', 'skipped'] as const).map((status) => (
              <Row
                key={status}
                style={{
                  justifyContent: 'space-between',
                  borderTopWidth: 1,
                  borderColor: palette.line,
                  paddingTop: 12,
                }}
              >
                <Copy>{status === 'missed' ? w('Not confirmed', 'بدون تأكيد') : t(status)}</Copy>
                <Copy bold style={{ fontSize: 24 }}>
                  {report.data!.summary[status]}
                </Copy>
              </Row>
            ))}
            <Copy muted>
              {w('Excluded from percentage', 'خارج النسبة')}: {t('pending')}{' '}
              {report.data.summary.pending} · {t('cancelled')} {report.data.summary.cancelled}
            </Copy>
            <Button
              quiet
              title={w('How is this calculated?', 'النسبة دي بتتحسب إزاي؟')}
              expanded={explain}
              onPress={() => setExplain(!explain)}
            />
            {explain && (
              <Copy muted>
                {w(
                  'Taken plus late, divided by evaluated doses. Pending and cancelled are excluded. These are confirmations, not proof of taking medicine or treatment effectiveness. Queued records count after the server accepts them.',
                  'تم التناول + تم التناول متأخرًا، مقسومين على الجرعات التي تم تقييمها. الجرعات المنتظرة والملغاة خارج الحساب. دي تأكيدات تسجيل، مش دليل على تناول الدواء أو فعالية العلاج. التأكيدات المنتظرة للإرسال بتدخل بعد قبول السيرفر.',
                )}
              </Copy>
            )}
          </Card>
          <Copy bold style={{ fontSize: 22 }}>
            {w('By medicine and course', 'حسب الدواء والروشتة')}
          </Copy>
          {report.data.courses.length === 0 && (
            <Copy muted>
              {w('No planned doses in this period.', 'لا توجد جرعات مخططة في الفترة دي.')}
            </Copy>
          )}
          {report.data.courses.map((item, i) => (
            <Card key={item.prescriptionId + item.medicationId + i}>
              <Copy bold>
                {item.drugName} · {item.dosage}
              </Copy>
              <Copy muted>
                {item.source === 'personal'
                  ? w('Added by patient', 'أضافه المريض')
                  : item.doctorName}
              </Copy>
              <Copy muted>
                {displayDate(item.startDate, language)} —{' '}
                {item.endDate ? displayDate(item.endDate, language) : t('noEndDate')}
              </Copy>
              <Copy bold>{counts(item.counts)}</Copy>
              <Copy muted>
                {w(
                  'Taken / evaluated · confirmation rate',
                  'تم التناول / الجرعات المقيّمة · نسبة التسجيل',
                )}
              </Copy>
              <Button
                secondary
                title={w('Show this medicine’s daily doses', 'عرض جرعات الدواء حسب اليوم')}
                onPress={() => {
                  setCourse(item.medicationId);
                  setDetails(true);
                }}
              />
              <Button
                quiet
                title={w('Source prescription', 'الروشتة المصدر')}
                onPress={() =>
                  navigate('prescription', { ...context, prescriptionId: item.prescriptionId })
                }
              />
            </Card>
          ))}
          <Copy bold style={{ fontSize: 22 }}>
            {w('Day by day', 'يوم بيوم')}
          </Copy>
          {report.data.days.map((item) => (
            <MenuRow
              key={item.date}
              icon="today"
              title={displayDate(item.date, language, true)}
              detail={counts(item.counts)}
              onPress={() => {
                setSelected(item.date);
                setCourse(null);
                setDetails(true);
              }}
            />
          ))}
        </>
      )}
      {details && (
        <>
          <Button
            quiet
            icon="back"
            title={w('Back to report overview', 'العودة لملخص التقرير')}
            onPress={() => setDetails(false)}
          />
          <Copy bold>
            {w('Dose details for', 'تفاصيل جرعات يوم')} {displayDate(date, language, true)}
          </Copy>
          <Choices
            options={window.days}
            value={date}
            onChange={setSelected}
            label={(value) => displayDate(value, language, true)}
          />
          {course && (
            <Button
              secondary
              title={w('Show all medicines', 'عرض كل الأدوية')}
              onPress={() => setCourse(null)}
            />
          )}
          <Choices
            options={doseFilters}
            value={filter}
            onChange={setFilter}
            label={(value) => (value === 'missed' ? w('Not confirmed', 'بدون تأكيد') : t(value))}
          />
          {day.loading && <Busy />}
          {!!day.error && (
            <Empty title={t('connection')} action={t('tryAgain')} onPress={day.reload} />
          )}
          {day.data && day.data.length >= 500 && (
            <Notice tone="warning">
              {w(
                'This day’s detail list reached its limit. Some rows may be missing; the report totals above are complete server counts.',
                'تفاصيل اليوم وصلت لحد العرض؛ فيه جرعات ممكن ما تظهرش. إجماليات التقرير فوق محسوبة كاملة من السيرفر.',
              )}
            </Notice>
          )}
          {day.data && visible.length === 0 && (
            <Copy muted>{t(day.data.length ? 'historyNoMatches' : 'noDoses')}</Copy>
          )}
          {visible.map((dose) => (
            <Card key={dose.id}>
              <Copy bold>
                {dose.drugName} · {dose.dosage}
              </Copy>
              <StatusBadge
                status={dose.status}
                label={dose.status === 'missed' ? w('Not confirmed', 'بدون تأكيد') : t(dose.status)}
              />
              <Copy>
                {t('scheduledAt')}:{' '}
                {new Date(dose.scheduledAt).toLocaleTimeString(language, {
                  timeZone: dose.timezone,
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Copy>
              {dose.takenAt && (
                <Copy muted>
                  {t('recordedAt')}:{' '}
                  {new Date(dose.takenAt).toLocaleString(language, { timeZone: dose.timezone })}
                </Copy>
              )}
              {dose.instructions && <Copy>{dose.instructions}</Copy>}
              <Button
                quiet
                title={w('Source prescription', 'الروشتة المصدر')}
                onPress={() =>
                  navigate('prescription', { ...context, prescriptionId: dose.prescriptionId })
                }
              />
            </Card>
          ))}
        </>
      )}
      <Copy muted>
        {w(
          'Dose details cover the latest 28 days. Earlier prescriptions and visits remain in the treatment record.',
          'تفاصيل الجرعات بتغطي آخر 28 يوم. الروشتات والزيارات الأقدم بتفضل في السجل العلاجي.',
        )}
      </Copy>
      <Button
        quiet
        title={t('refresh')}
        onPress={() => {
          report.reload();
          day.reload();
        }}
      />
    </Page>
  );
}
