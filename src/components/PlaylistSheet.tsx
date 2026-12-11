// Saját lista megosztása: link, közös szerkesztés (Plus), szerkesztők
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { Avatar, Button, Row, Sheet } from './ui';
import { t } from '../lib/i18n';
import {
  disableCollabFlow, enableCollabFlow, failToast, isPlus, playlistInfo, removeMemberFlow, sendInviteFlow, shareLinkFlow, stopSharingFlow, type PlaylistInfo,
} from '../lib/share';
import { useColors } from '../theme';

export function PlaylistSheet({ visible, onClose, playlistId, name }: { visible: boolean; onClose: () => void; playlistId: number; name: string }) {
  const C = useColors();
  const [info, setInfo] = useState<PlaylistInfo | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setInfo(await playlistInfo(playlistId)); } catch (e) { failToast(e); onClose(); }
  }, [playlistId, onClose]);
  useEffect(() => { if (visible) { setInfo(null); void load(); } }, [visible, load]);

  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); await load(); } finally { setBusy(false); } };
  const plus = isPlus();

  return (
    <Sheet visible={visible} onClose={onClose} title={t('share.title')}>
      {!info ? <View style={{ padding: 30 }}><ActivityIndicator color={C.text} /></View> : (
        <ScrollView contentContainerStyle={{ paddingBottom: 8 }}>
          <Text style={{ color: C.muted, paddingHorizontal: 18, paddingBottom: 6, lineHeight: 20 }}>{t('share.sub')}</Text>
          <View style={{ paddingHorizontal: 16, gap: 10, paddingVertical: 8 }}>
            <Button title={info.share_code ? t('share.copyLink') : t('share.send')} icon="share-outline" loading={busy}
              onPress={() => void run(() => shareLinkFlow(info.id, name, info.share_code))} />
            {info.share_code && !info.collab ? <Button variant="ghost" title={t('share.stop')} icon="close-circle-outline" onPress={() => void run(() => stopSharingFlow(info.id))} /> : null}
          </View>

          <Text style={{ color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', paddingHorizontal: 18, paddingTop: 12 }}>{t('share.collab')}</Text>
          <Text style={{ color: C.muted, paddingHorizontal: 18, paddingVertical: 6, lineHeight: 20 }}>{plus ? t('share.collabText') : t('share.plusText')}</Text>
          {info.collab ? (
            <View>
              <Row icon="person-add-outline" label={t('share.inviteSend')} onPress={() => info.share_code && info.invite_code && void sendInviteFlow(name, info.share_code, info.invite_code)} />
              <Row icon="refresh-outline" label={t('share.newInvite')} onPress={() => void run(() => enableCollabFlow(info.id, name, true))} />
              <Row icon="stop-circle-outline" label={t('share.collabOff')} danger onPress={() => void run(() => disableCollabFlow(info.id))} />
              {info.member_list.length > 0 ? (
                <View style={{ paddingTop: 8 }}>
                  <Text style={{ color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', paddingHorizontal: 18, paddingBottom: 4 }}>{t('share.members', { n: info.member_list.length })}</Text>
                  {info.member_list.map((m) => {
                    const label = m.display_name || m.username;
                    return (
                      <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 }}>
                        <Avatar name={label} size={36} />
                        <Text style={{ flex: 1, color: C.text, fontSize: 15.5 }}>{label}</Text>
                        <Button variant="ghost" title={t('share.removeMember')} style={{ height: 36, paddingHorizontal: 12 }} onPress={() => void run(() => removeMemberFlow(info.id, m.id, label))} />
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </View>
          ) : (
            <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>
              <Button variant="soft" icon="people-outline" title={t('share.collab')} disabled={!plus} onPress={() => void run(() => enableCollabFlow(info.id, name))} />
            </View>
          )}
        </ScrollView>
      )}
    </Sheet>
  );
}
