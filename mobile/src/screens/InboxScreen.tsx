import React from 'react';
import { useApp } from '../AppContext';
import { Button, Busy, Card, Copy, Page, useAction } from '../components/ui';
import { usePage } from '../components/usePage';
import { Paging } from '../components/Paging';
import type { Notification } from '../core/types';
export function InboxScreen() {
  const { api, t, language } = useApp(),
    { busy, run } = useAction();
  const inbox = usePage<Notification>('/api/notifications');
  return (
    <Page>
      <Copy heading>{t('inbox')}</Copy>
      <Button secondary title={t('refresh')} onPress={inbox.reload} />
      {inbox.loading && <Busy />}
      {!!inbox.error && <Copy>{t('connection')}</Copy>}
      {inbox.data?.length === 0 && (
        <Card>
          <Copy muted>{t('noNotifications')}</Copy>
        </Card>
      )}
      {inbox.data?.map((item) => (
        <Card key={item.id}>
          <Copy>{item.title}</Copy>
          <Copy muted>{item.body ?? item.message}</Copy>
          <Copy muted>{new Date(item.sentAt).toLocaleString(language)}</Copy>
          {!item.read && (
            <Button
              secondary
              title={t('markRead')}
              disabled={busy}
              onPress={() =>
                run(async () => {
                  await api.request('/api/notifications/' + item.id, 'PUT', { read: true });
                  inbox.reload();
                })
              }
            />
          )}
        </Card>
      ))}
      <Paging page={inbox} />
    </Page>
  );
}
