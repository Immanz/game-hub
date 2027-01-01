import { Link } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { comingUp, games } from '../games/catalog';
import { theme } from '../theme';

export default function Home() {
  const edge = useSafeAreaInsets(), wide = useWindowDimensions().width >= 700;
  return (
    <ScrollView contentContainerStyle={[s.page, { paddingTop: edge.top + 20, paddingBottom: edge.bottom + 28, paddingLeft: edge.left + 18, paddingRight: edge.right + 18 }]}>
      <Text style={s.title} accessibilityRole="header">Game Hub</Text>
      <View style={[s.list, wide && s.row]}>
        {games.map(g => (
          <Link key={g.id} href={{ pathname: '/play/[id]', params: { id: g.id } }} asChild>
            <Pressable accessibilityLabel={`Play ${g.name}`} style={StyleSheet.flatten([s.card, wide && s.half, { backgroundColor: g.color }])}>
              <View style={s.words}>
                <Text style={[s.name, { color: g.ink }]}>{g.name}</Text>
                <Text style={[s.blurb, { color: g.ink }]}>{g.blurb}</Text>
                <View style={[s.play, { backgroundColor: g.ink }]}><Text style={[s.playText, { color: g.color }]}>Play</Text></View>
              </View>
              <Image source={g.art} style={s.art} resizeMode="contain" />
            </Pressable>
          </Link>
        ))}
      </View>
      <Text style={s.next}>Coming up: {comingUp.join(', ')}</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { gap: 18, width: '100%', maxWidth: 1000, alignSelf: 'center' },
  title: { color: theme.text, fontSize: 38, fontWeight: '800' },
  list: { gap: 14 },
  row: { flexDirection: 'row' },
  card: { borderRadius: 20, minHeight: 190, flexDirection: 'row', overflow: 'hidden' },
  half: { flex: 1 },
  words: { flex: 1, padding: 18, gap: 6, justifyContent: 'center', alignItems: 'flex-start' },
  name: { fontSize: 28, fontWeight: '800' },
  blurb: { fontSize: 16, lineHeight: 21, fontWeight: '500' },
  play: { marginTop: 8, borderRadius: 22, paddingHorizontal: 22, minHeight: 44, justifyContent: 'center' },
  playText: { fontSize: 17, fontWeight: '800' },
  art: { width: '44%', height: '100%', marginRight: 6 },
  next: { color: theme.dim, fontSize: 15 },
});
