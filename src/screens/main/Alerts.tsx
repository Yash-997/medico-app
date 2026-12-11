import { useState } from 'react';
import { View } from 'react-native';
import { Card, Chip, EmptyState, Muted, Row, Screen, T, TextLink } from '../../components/ui';
import { AlertRow } from '../../components/domain';
import { space } from '../../theme/tokens';
import { useAlerts, useSession } from '../../store/session';
import { valueOf } from '../../lib/types';
import * as repo from '../../lib/repo';
import { useAction } from '../../lib/useAction';
import type { MainProps } from '../../navigation/types';

export function AlertsScreen({ navigation }: MainProps<'Alerts'>) {
  const alerts = useAlerts();
  const s = useSession();
  const { run } = useAction();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const read = valueOf(s.profile)?.readAlerts ?? {};
  const uid = s.user?.uid;
  const unread = alerts.filter((a) => !read[a.id]);
  const list = filter === 'all' ? alerts : unread;

  return (
    <Screen
      title="Notifications"
      onBack={navigation.goBack}
      right={unread.length && uid ? <TextLink title="Mark all read" onPress={() => run(() => repo.markAlertsRead(uid, unread.map((a) => a.id)), { success: 'All marked as read' })} /> : null}
    >
      <Muted>Missed doses, medicine box problems and appointments in the next 24 hours, from the last 7 days.</Muted>
      <Row gap={space.s}>
        <Chip label={`All (${alerts.length})`} selected={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label={`Unread (${unread.length})`} selected={filter === 'unread'} onPress={() => setFilter('unread')} />
      </Row>
      {list.length === 0 ? (
        <EmptyState icon="notifications-off-outline" title={filter === 'unread' ? 'Nothing unread' : 'All clear'} body="No missed doses or box problems in the last 7 days." />
      ) : (
        list.map((a, i) => (
          <Card key={a.id} index={i} onPress={() => uid && !read[a.id] && run(() => repo.markAlertsRead(uid, [a.id]))} tone={read[a.id] ? 'surface' : 'rose'}>
            <AlertRow a={a} unread={!read[a.id]} now={s.now} />
            <View style={{ marginTop: space.s }}>
              <T v="small">{a.body}</T>
            </View>
          </Card>
        ))
      )}
      <TextLink title="Notification preferences" onPress={() => navigation.navigate('NotificationSettings')} />
    </Screen>
  );
}
