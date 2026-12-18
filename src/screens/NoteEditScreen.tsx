import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  View,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Text,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { saveNote, getNote, deleteNote } from '../storage/notesStorage';
import type { RootStackParamList } from '../../App';

type Props = NativeStackScreenProps<RootStackParamList, 'NoteEdit'>;

export default function NoteEditScreen({ route, navigation }: Props) {
  const { id } = route.params ?? {};
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loaded, setLoaded] = useState(!id);
  const dirtyRef = useRef(false);

  useEffect(() => {
    if (!id) {
      setLoaded(true);
      return;
    }
    (async () => {
      const note = await getNote(id);
      if (note) {
        setTitle(note.title);
        setContent(note.content);
      }
      setLoaded(true);
    })();
  }, [id]);

  const handleSave = async () => {
    if (!title.trim() && !content.trim()) {
      navigation.goBack();
      return;
    }
    await saveNote({ id, title: title.trim(), content });
    navigation.goBack();
  };

  const handleDelete = () => {
    if (!id) {
      navigation.goBack();
      return;
    }
    Alert.alert('메모 삭제', '이 메모를 삭제할까요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          await deleteNote(id);
          navigation.goBack();
        },
      },
    ]);
  };

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity onPress={handleSave} style={styles.headerBtn}>
          <Text style={styles.headerBtnText}>저장</Text>
        </TouchableOpacity>
      ),
      headerLeft: () =>
        id ? (
          <TouchableOpacity onPress={handleDelete} style={styles.headerBtn}>
            <Text style={[styles.headerBtnText, styles.deleteText]}>삭제</Text>
          </TouchableOpacity>
        ) : undefined,
    });
  }, [navigation, title, content, id]);

  if (!loaded) return <View style={styles.safeArea} />;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <TextInput
          style={styles.titleInput}
          placeholder="제목"
          placeholderTextColor="#c0c0c5"
          value={title}
          onChangeText={(t) => {
            dirtyRef.current = true;
            setTitle(t);
          }}
        />
        <TextInput
          style={styles.contentInput}
          placeholder="메모를 입력하세요"
          placeholderTextColor="#c0c0c5"
          value={content}
          onChangeText={(t) => {
            dirtyRef.current = true;
            setContent(t);
          }}
          multiline
          textAlignVertical="top"
        />
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  titleInput: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1c1c1e',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  contentInput: {
    flex: 1,
    fontSize: 16,
    color: '#1c1c1e',
    paddingHorizontal: 20,
    paddingBottom: 20,
    lineHeight: 22,
  },
  headerBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  headerBtnText: {
    fontSize: 16,
    color: '#3d7bfd',
    fontWeight: '600',
  },
  deleteText: {
    color: '#ff3b30',
  },
});
