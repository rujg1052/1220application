import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import NoteListScreen from './src/screens/NoteListScreen';
import NoteEditScreen from './src/screens/NoteEditScreen';

export type RootStackParamList = {
  NoteList: undefined;
  NoteEdit: { id?: string } | undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <StatusBar style="dark" />
        <Stack.Navigator initialRouteName="NoteList">
          <Stack.Screen
            name="NoteList"
            component={NoteListScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="NoteEdit"
            component={NoteEditScreen}
            options={{ title: '', headerBackTitle: '목록' }}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
