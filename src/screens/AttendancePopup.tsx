import React, { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { api } from '../api';
import { useGame } from '../game/GameContext';
import type { Reward } from '../game/economy';
import { Button, C, RewardChips } from '../ui';
import { UiIcon } from '../scene';

/** 7일 출석판 */
export default function AttendancePopup({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, apply } = useGame();
  const [busy, setBusy] = useState(false);
  const [got, setGot] = useState<Reward | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!state) return null;

  const p = state.profile;
  const rewards = state.attendance_rewards;
  // 오늘 받을(또는 받은) 칸
  const todayIdx = p.att_claimed_today ? (p.att_count - 1) % 7 : p.att_count % 7;
  const cycleStart = p.att_claimed_today ? p.att_count - 1 - todayIdx : p.att_count - todayIdx;

  const claim = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.attendance();
      apply(r.state);
      setGot(r.reward);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    setGot(null);
    setError(null);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.box}>
          <View style={styles.titleRow}>
            <UiIcon name="attend" size={30} />
            <Text style={styles.title}>출석 보상</Text>
          </View>
          <Text style={styles.sub}>매일 접속하면 7일마다 큰 보상을 받아요. 누적 {p.att_count}일</Text>
          <View style={styles.grid}>
            {rewards.map((r, i) => {
              const day = cycleStart + i;
              const done = day < p.att_count;
              const today = i === todayIdx;
              return (
                <View
                  key={i}
                  style={[
                    styles.cell,
                    i === 6 && styles.cellBig,
                    today && !done && { borderColor: C.primary, backgroundColor: '#3b3424' },
                    done && { opacity: 0.45 },
                  ]}
                >
                  <Text style={[styles.day, today && { color: C.primary }]}>{i + 1}일차</Text>
                  <RewardChips reward={r} size="s" />
                  {done && <Text style={styles.check}>받음</Text>}
                </View>
              );
            })}
          </View>
          {got && (
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Text style={styles.got}>받았어요!</Text>
              <RewardChips reward={got} />
            </View>
          )}
          {error && <Text style={styles.error}>{error}</Text>}
          <View style={styles.row}>
            {!p.att_claimed_today && (
              <Button label={busy ? '받는 중…' : '오늘 보상 받기'} onPress={claim} disabled={busy} style={{ flex: 1 }} />
            )}
            <Button label="닫기" color="#8fb3ff" onPress={close} style={{ flex: p.att_claimed_today ? 1 : 0.6 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#05040acc', alignItems: 'center', justifyContent: 'center', padding: 18 },
  box: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#211d33f2',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#14121c',
    padding: 16,
    gap: 10,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  title: { color: C.text, fontSize: 22, fontWeight: '900', textAlign: 'center' },
  sub: { color: C.sub, fontSize: 12, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  cell: {
    width: '30%',
    minHeight: 76,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#14121c',
    backgroundColor: '#3a3452',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    gap: 4,
  },
  cellBig: { width: '94%', minHeight: 60 },
  day: { color: C.text, fontWeight: '900', fontSize: 12 },
  check: { color: C.ok, fontWeight: '900', fontSize: 11 },
  got: { color: C.primary, fontWeight: '900', fontSize: 16 },
  error: { color: C.danger, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10 },
});
