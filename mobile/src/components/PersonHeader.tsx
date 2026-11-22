import React from 'react';
import { View } from 'react-native';
import { Copy, Row, palette } from './ui';
/** One consistent identity treatment across patient, doctor and caregiver journeys. */
export function PersonHeader({ name, subtitle }: { name: string; subtitle?: string }) {
  return (
    <Row style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
      <View
        style={{
          width: 60,
          height: 60,
          borderRadius: 22,
          backgroundColor: palette.soft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Copy heading style={{ color: palette.accent }}>
          {name.trim().slice(0, 1) || '•'}
        </Copy>
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        <Copy heading>{name}</Copy>
        {subtitle && <Copy muted>{subtitle}</Copy>}
      </View>
    </Row>
  );
}
