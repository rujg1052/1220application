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
import { C } from './src/ui';
import { UpdateGate } from './src/UpdateGate';

export type RootStackParamList = {
  Home: undefined;
  Gacha: undefined;
  Collection: undefined;
  Adventure: undefined;
  Battle: { stageId: number };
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
            <Stack.Screen name="Gacha" component={GachaScreen} options={{ title: '소환' }} />
            <Stack.Screen name="Collection" component={CollectionScreen} options={{ title: '보관함' }} />
            <Stack.Screen name="Adventure" component={AdventureScreen} options={{ title: '모험' }} />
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
