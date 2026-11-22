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
import {
  doseFilters,
  filterHistory,
  historyWindow,
  orderedReportCourses,
  type DoseFilter,
} from '../core/history';
import { countsSummary } from '../core/product';
import type { Navigate, RouteParams } from '../core/navigation';
import type { DoseCounts, DoseReport, Occurrence, PatientProfile } from '../core/types';
function DoseBreakdown({ counts }: { counts: DoseCounts }) {
  const w = useWords();
  const { language } = useApp();
  return (
    <View
      style={{
        flexDirection: language === 'ar' ? 'row-reverse' : 'row',
        flexWrap: 'wrap',
        gap: 10,
      }}
    >
      {(
        [
          ['taken', w('On time', 'في الموعد'), palette.success, palette.successSoft],
          ['late', w('Recorded late', 'مسجّلة متأخرة'), palette.warning, palette.warningSoft],
          ['missed', w('Not confirmed', 'بدون تأكيد'), palette.danger, '#fff1f1'],
          ['skipped', w('Marked as skipped', 'تم تسجيل تخطّيها'), palette.muted, palette.paper],
        ] as const
      ).map(([status, label, color, backgroundColor]) => (
        <View
          key={status}
          style={{
            flexGrow: 1,
            flexBasis: '44%',
            padding: 12,
            borderRadius: 14,
            gap: 4,
            backgroundColor,
          }}
        >
          <Copy bold style={{ fontSize: 24, color }}>
            {counts[status]}
          </Copy>
          <Copy style={{ fontSize: 15 }}>{label}</Copy>
        </View>
      ))}
    </View>
  );
}
function DoseBar({ counts }: { counts: DoseCounts }) {
  const total = counts.taken + counts.late + counts.missed + counts.skipped;
  if (!total) return null;
  return (
    <Row
      style={{
        height: 12,
        borderRadius: 6,
        overflow: 'hidden',
        gap: 2,
        flexWrap: 'nowrap',
        marginVertical: 4,
      }}
    >
      {(
        [
          ['taken', palette.accent],
          ['late', '#a76227'],
          ['missed', '#697b74'],
          ['skipped', '#bc655e'],
        ] as const
      ).map(([key, color]) =>
        counts[key] > 0 ? (
          <View key={key} style={{ flex: counts[key], height: 12, backgroundColor: color }} />
        ) : null,
      )}
    </Row>
  );
}
function RecordedCount({ counts, large = false }: { counts: DoseCounts; large?: boolean }) {
  const w = useWords();
  const summary = countsSummary(counts);
  return (
    <Copy bold style={{ fontSize: large ? 25 : 19 }}>
      {summary.evaluated
        ? w(
            `Recorded as taken: ${summary.confirmed} of ${summary.evaluated} doses`,
            `تم تسجيل تناول ${summary.confirmed} من ${summary.evaluated} جرعة`,
          )
        : w('No doses to evaluate in this period', 'لا توجد جرعات للتقييم في الفترة دي')}
    </Copy>
  );
}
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
    details && target && ready
      ? `/api/dose-occurrences?patientId=${target}&from=${date}&to=${date}`
      : null,
    report.revision,
  );
  const visible = filterHistory(day.data || [], filter).filter(
    (dose) => !course || dose.medicationId === course,
  );
  const context = { patientId: target || undefined, patientName };
  const selectedCourse = report.data?.courses.find((item) => item.medicationId === course);
  return (
    <Page scrollRef={pageRef} contentContainerStyle={{ gap: 16 }}>
      <View style={{ gap: 4 }}>
        <Copy heading>{w('Dose report', 'تقرير الجرعات')}</Copy>
        {patientName && <Copy bold>{patientName}</Copy>}
        <Copy muted>
          {displayDate(window.from, language)} — {displayDate(window.to, language)}
        </Copy>
      </View>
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
              setDetails(false);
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
              setDetails(false);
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
          <Card style={{ backgroundColor: palette.soft, borderWidth: 0 }}>
            <Copy bold>{w('This period at a glance', 'ملخص الفترة')}</Copy>
            <RecordedCount counts={report.data.summary} large />
            <DoseBar counts={report.data.summary} />
            <DoseBreakdown counts={report.data.summary} />
            <Copy muted>
              {w('Awaiting outcome', 'لم تُحسم بعد')} {report.data.summary.pending} ·{' '}
              {w('Cancelled', 'ملغاة')} {report.data.summary.cancelled}
            </Copy>
            <Button
              quiet
              title={w('About these numbers', 'توضيح الأرقام')}
              expanded={explain}
              onPress={() => setExplain(!explain)}
            />
            {explain && (
              <Copy muted>
                {w('Patient time', 'بتوقيت المريض')}: {timezone}
                {'\n'}
                {w(
                  'Taken and late are recorded confirmations. Pending and cancelled doses are excluded from the evaluated total. Offline records appear after the server accepts them. Medicines without tracked reminders are not assessed. These numbers do not prove ingestion or treatment effectiveness.',
                  'الإجمالي يجمع المسجّل في الموعد والمتأخر وبدون تأكيد وما تم تخطّيه. المنتظر والملغى خارج التقييم. التسجيلات بدون إنترنت تظهر بعد قبولها من السيرفر. الأدوية غير المتابَعة لا تدخل التقييم. الأرقام ليست دليلًا على تناول الدواء أو فعالية العلاج.',
                )}
              </Copy>
            )}
          </Card>
          <Copy muted>
            {w(
              'Only doses tracked in Dawak appear here. A missing confirmation does not prove a medicine was not taken.',
              'التقرير يخص الجرعات المتابَعة في دواك فقط. عدم التأكيد لا يثبت عدم تناول الدواء.',
            )}
          </Copy>
          <Copy bold style={{ fontSize: 22 }}>
            {w('Each medicine', 'ملخص كل دواء')}
          </Copy>
          {report.data.courses.length === 0 && (
            <Copy muted>
              {w('No planned doses in this period.', 'لا توجد جرعات مخططة في الفترة دي.')}
            </Copy>
          )}
          {orderedReportCourses(report.data.courses).map((item, i) => (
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
              <RecordedCount counts={item.counts} />
              <DoseBar counts={item.counts} />
              <Copy muted>
                {w('Unconfirmed', 'بدون تأكيد')}: {item.counts.missed} ·{' '}
                {w('Recorded not taken', 'مسجّلة لم تُؤخذ')}: {item.counts.skipped}
              </Copy>
              <Button
                secondary
                title={w('View dose details', 'عرض تفاصيل الجرعات')}
                onPress={() => {
                  setCourse(item.medicationId);
                  setFilter('all');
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
          <Button
            secondary
            icon="today"
            title={w('Browse the daily record', 'عرض السجل يومًا بيوم')}
            onPress={() => {
              setCourse(null);
              setFilter('all');
              setDetails(true);
            }}
          />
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
          {selectedCourse && (
            <Card>
              <Copy bold>
                {selectedCourse.drugName} · {selectedCourse.dosage}
              </Copy>
              <RecordedCount counts={selectedCourse.counts} />
            </Card>
          )}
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
