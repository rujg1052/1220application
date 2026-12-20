import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GameProvider } from './src/game/GameContext';
import HomeScreen from './src/screens/HomeScreen';
import GachaScreen from './src/screens/GachaScreen';
import CollectionScreen from './src/screens/CollectionScreen';
import AdventureScreen from './src/screens/AdventureScreen';
import BattleScreen from './src/screens/BattleScreen';
import CharacterDetailScreen from './src/screens/CharacterDetailScreen';
import MissionsScreen from './src/screens/MissionsScreen';
import MailScreen from './src/screens/MailScreen';
import { C } from './src/ui';
import { UpdateGate } from './src/UpdateGate';

export type RootStackParamList = {
  Home: undefined;
  Gacha: undefined;
  Collection: undefined;
  Adventure: undefined;
  Battle: { stageId: number };
  CharacterDetail: { id: string };
  Missions: undefined;
  Mail: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: C.bg, card: C.panel, text: C.text, primary: C.primary },
};

export default function App() {
  return (
    <SafeAreaProvider>
      <UpdateGate>
      <GameProvider>
        <NavigationContainer theme={theme}>
          <StatusBar style="light" />
          <Stack.Navigator initialRouteName="Home" screenOptions={{ headerBackTitle: '뒤로' }}>
            <Stack.Screen name="Home" component={HomeScreen} options={{ headerShown: false }} />
            <Stack.Screen name="Gacha" component={GachaScreen} options={{ title: '모집' }} />
            <Stack.Screen name="Collection" component={CollectionScreen} options={{ title: '캐릭터' }} />
            <Stack.Screen name="Adventure" component={AdventureScreen} options={{ title: '모험' }} />
            <Stack.Screen name="CharacterDetail" component={CharacterDetailScreen} options={{ title: '캐릭터 정보' }} />
            <Stack.Screen name="Missions" component={MissionsScreen} options={{ title: '임무' }} />
            <Stack.Screen name="Mail" component={MailScreen} options={{ title: '우편함' }} />
            <Stack.Screen
              name="Battle"
              component={BattleScreen}
              options={{ headerShown: false, gestureEnabled: false }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      </GameProvider>
      </UpdateGate>
    </SafeAreaProvider>
  );
}
