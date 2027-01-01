import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GameView } from '../../components/GameView';
import { games } from '../../games/catalog';
import { theme } from '../../theme';

export default function Play() {
  const { id } = useLocalSearchParams<{ id: string }>(), game = games.find(g => g.id === id), edge = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  if (!game) return <View style={s.missing}><Stack.Screen options={{ title: 'Not found' }} /><Text style={s.text}>That game does not exist.</Text></View>;
  const sideways = width > height && height < 500;
  return (
    <View style={{ flex: 1, backgroundColor: game.screen, paddingBottom: edge.bottom, paddingLeft: edge.left, paddingRight: edge.right }}>
      {/* Swipe-back is off because players drag across the screen to aim. */}
      <Stack.Screen options={{ title: game.name, headerStyle: { backgroundColor: game.screen }, headerTintColor: theme.text, gestureEnabled: false, headerShown: !sideways }} />
      <GameView game={game} />
    </View>
  );
}

const s = StyleSheet.create({ missing: { flex: 1, alignItems: 'center', justifyContent: 'center' }, text: { color: theme.text, fontSize: 17 } });
