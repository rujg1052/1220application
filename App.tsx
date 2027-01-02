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
import PartyScreen from './src/screens/PartyScreen';
import CoverScreen from './src/screens/CoverScreen';
import TowerScreen from './src/screens/TowerScreen';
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
  Battle: { stageId: number; hard?: boolean; floor?: number };
  Tower: undefined;
  /** 엄폐 사격전 시안 */
  Cover: undefined;
  Party: undefined;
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
          <Stack.Navigator
            initialRouteName="Home"
            // 모든 화면이 한 장면: 위쪽 머리줄 없이, 각 화면이 배경·뒤로 버튼을 직접 그림
            screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: C.bg } }}
          >
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen name="Gacha" component={GachaScreen} />
            <Stack.Screen name="Collection" component={CollectionScreen} />
            <Stack.Screen name="Adventure" component={AdventureScreen} />
            <Stack.Screen name="CharacterDetail" component={CharacterDetailScreen} />
            <Stack.Screen name="Missions" component={MissionsScreen} />
            <Stack.Screen name="Mail" component={MailScreen} />
            <Stack.Screen name="Battle" component={BattleScreen} options={{ gestureEnabled: false }} />
            <Stack.Screen name="Cover" component={CoverScreen} options={{ gestureEnabled: false }} />
            <Stack.Screen name="Party" component={PartyScreen} />
            <Stack.Screen name="Tower" component={TowerScreen} />
          </Stack.Navigator>
        </NavigationContainer>
      </GameProvider>
      </UpdateGate>
    </SafeAreaProvider>
  );
}
