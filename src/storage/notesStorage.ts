import AsyncStorage from '@react-native-async-storage/async-storage';
import { Note } from '../types/note';

const STORAGE_KEY = '@memo_app/notes';

async function readAll(): Promise<Note[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as Note[];
    return [];
  } catch {
    return [];
  }
}

async function writeAll(notes: Note[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
}

export async function getNotes(): Promise<Note[]> {
  const notes = await readAll();
  return notes.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getNote(id: string): Promise<Note | undefined> {
  const notes = await readAll();
  return notes.find((n) => n.id === id);
}

export async function saveNote(input: {
  id?: string;
  title: string;
  content: string;
}): Promise<Note> {
  const notes = await readAll();
  const now = Date.now();

  if (input.id) {
    const idx = notes.findIndex((n) => n.id === input.id);
    if (idx >= 0) {
      const updated: Note = {
        ...notes[idx],
        title: input.title,
        content: input.content,
        updatedAt: now,
      };
      notes[idx] = updated;
      await writeAll(notes);
      return updated;
    }
  }

  const created: Note = {
    id: `${now}-${Math.random().toString(36).slice(2, 9)}`,
    title: input.title,
    content: input.content,
    createdAt: now,
    updatedAt: now,
  };
  notes.push(created);
  await writeAll(notes);
  return created;
}

export async function deleteNote(id: string): Promise<void> {
  const notes = await readAll();
  const next = notes.filter((n) => n.id !== id);
  await writeAll(next);
}
