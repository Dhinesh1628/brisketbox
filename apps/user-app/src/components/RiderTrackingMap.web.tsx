import React from 'react';
import { View, Text, StyleSheet, Pressable, Image } from 'react-native';
import { theme } from '../theme';
import { Navigation, Map } from 'lucide-react-native';

interface RiderTrackingMapProps {
  riderLocation?: { latitude: number; longitude: number };
  deliveryLocation: { latitude: number; longitude: number };
  storeLocation?: { latitude: number; longitude: number };
  orderStatus: string;
  onPressTrack?: () => void;
}

export const RiderTrackingMap: React.FC<RiderTrackingMapProps> = ({
  riderLocation,
  deliveryLocation,
  storeLocation,
  orderStatus,
  onPressTrack,
}) => {
  const isOutForDelivery = orderStatus === 'OUT_FOR_DELIVERY' || orderStatus === 'Out for Delivery';
  const isPacked = orderStatus === 'PACKED' || orderStatus === 'Cold Box Packed';

  const mapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '';
  const staticMapUrl = mapsKey && storeLocation && deliveryLocation
    ? `https://maps.googleapis.com/maps/api/staticmap?center=${storeLocation.latitude},${storeLocation.longitude}&zoom=14&size=400x200&maptype=roadmap&markers=color:red%7Clabel:S%7C${storeLocation.latitude},${storeLocation.longitude}&markers=color:green%7Clabel:D%7C${deliveryLocation.latitude},${deliveryLocation.longitude}&markers=color:blue%7Clabel:R%7C${riderLocation?.latitude || storeLocation.latitude},${riderLocation?.longitude || storeLocation.longitude}&key=${encodeURIComponent(mapsKey)}`
    : undefined;

  return (
    <View style={styles.container}>
      {staticMapUrl ? (
        <Image
          source={{ uri: staticMapUrl }}
          style={styles.map}
          resizeMode="cover"
        />
      ) : (
        <View style={styles.mapPlaceholder}>
          <Map size={48} color={theme.colors.textMuted} />
          <Text style={styles.placeholderText}>Map preview unavailable on web</Text>
          <Text style={styles.placeholderSubtext}>Open in app for live tracking</Text>
        </View>
      )}

      {/* Status overlay */}
      <View style={styles.statusOverlay}>
        <View style={styles.statusRow}>
          <View style={[
            styles.statusDot,
            isOutForDelivery && styles.statusDotActive,
            isPacked && !isOutForDelivery && styles.statusDotPending,
          ]} />
          <Text style={[
            styles.statusText,
            isOutForDelivery && styles.statusTextActive,
          ]}>
            {isOutForDelivery ? 'Out for Delivery' : isPacked ? 'Packed & Ready' : 'Order Confirmed'}
          </Text>
        </View>
        
        {isOutForDelivery && onPressTrack && (
          <Pressable style={styles.trackBtn} onPress={onPressTrack}>
            <Navigation size={14} color="#ffffff" />
            <Text style={styles.trackBtnText}>Track Live</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: 200,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  map: {
    width: '100%',
    height: '100%',
  },
  mapPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceSubtle,
    padding: 20,
  },
  placeholderText: {
    color: theme.colors.textSecondary,
    fontSize: 16,
    fontWeight: '600',
    marginTop: 12,
    textAlign: 'center',
  },
  placeholderSubtext: {
    color: theme.colors.textMuted,
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
  statusOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(13, 14, 17, 0.9)',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.colors.border,
  },
  statusDotActive: {
    backgroundColor: theme.colors.primary,
  },
  statusDotPending: {
    backgroundColor: theme.colors.amber,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  statusTextActive: {
    color: theme.colors.primary,
  },
  trackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  trackBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
});