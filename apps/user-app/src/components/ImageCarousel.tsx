import React, { useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { View, Text, FlatList, StyleSheet, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { theme } from '../theme';
import { assetUrl } from '../config';
import type { ProductPhoto } from '../config/productPhotos';

// Swipeable full-width photos with page dots and an optional caption. One photo shows without dots.
export const ImageCarousel: React.FC<{ photos: ProductPhoto[]; height?: number }> = ({ photos, height = 300 }) => {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const page = Math.round(e.nativeEvent.contentOffset.x / width);
    if (page !== index && page >= 0 && page < photos.length) setIndex(page);
  };

  return (
    <View style={{ height, backgroundColor: theme.colors.surfaceSubtle }}>
      <FlatList
        data={photos}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(p, i) => `${p.path}_${i}`}
        onScroll={onScroll}
        scrollEventThrottle={16}
        scrollEnabled={photos.length > 1}
        renderItem={({ item }) => (
          <View style={{ width, height }}>
            <Image
              source={assetUrl(item.path)}
              style={{ width, height }}
              contentFit="cover"
              transition={200}
              placeholder={theme.colors.surfaceSubtle}
              placeholderContentFit="scale-down"
            />
            {!!item.caption && (
              <View style={styles.caption}>
                <Text style={styles.captionText} numberOfLines={1}>{item.caption}</Text>
              </View>
            )}
          </View>
        )}
      />
      {photos.length > 1 && (
        <View style={styles.dots} pointerEvents="none">
          {photos.map((p, i) => (
            <View key={`${p.path}_${i}`} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  caption: { position: 'absolute', left: 12, bottom: 34, backgroundColor: 'rgba(15,23,42,0.72)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, maxWidth: '90%' },
  captionText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  dots: { position: 'absolute', bottom: 12, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.6)' },
  dotActive: { width: 20, backgroundColor: '#ffffff' },
});
