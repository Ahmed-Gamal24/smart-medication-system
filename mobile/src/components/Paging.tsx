import React from 'react';
import { View } from 'react-native';
import { useApp } from '../AppContext';
import { Button, styles } from './ui';
export function Paging({
  page,
}: {
  page: {
    previous: () => void;
    next: () => void;
    hasPrevious: boolean;
    hasNext: boolean;
    loading: boolean;
  };
}) {
  const { t } = useApp();
  return (
    <View style={styles.row}>
      {page.hasPrevious && (
        <Button
          secondary
          title={t('previousPage')}
          disabled={page.loading}
          onPress={page.previous}
        />
      )}
      {page.hasNext && (
        <Button secondary title={t('nextPage')} disabled={page.loading} onPress={page.next} />
      )}
    </View>
  );
}
