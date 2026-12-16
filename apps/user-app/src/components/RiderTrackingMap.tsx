import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Dimensions, Pressable } from 'react-native';
import MapView, { Marker, Polyline, Camera } from 'react-native-maps';
import { theme } from '../theme';
import { Truck, MapPin, Navigation } from 'lucide-react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, interpolate } from 'react-native-reanimated';

interface RiderTrackingMapProps {
  riderLocation?: { latitude: number; longitude: number };
  deliveryLocation: { latitude: number; longitude: number };
  storeLocation?: { latitude: number; longitude: number };
  orderStatus: string;
  onPressTrack?: () => void;
}

const { width } = Dimensions.get('window');

export const RiderTrackingMap: React.FC<RiderTrackingMapProps> = ({
  riderLocation,
  deliveryLocation,
  storeLocation,
  orderStatus,
  onPressTrack,
}) => {
  const mapRef = useRef<MapView>(null);
  const animationProgress = useSharedValue(0);

  // Animate rider marker along route
  useEffect(() => {
    if (riderLocation && storeLocation && orderStatus === 'OUT_FOR_DELIVERY') {
      animationProgress.value = withTiming(1, { duration: 30000, easing: (t) => t }); // Linear over 30s
    }
  }, [riderLocation, storeLocation, orderStatus]);

  const isOutForDelivery = orderStatus === 'OUT_FOR_DELIVERY' || orderStatus === 'Out for Delivery';
  const isPacked = orderStatus === 'PACKED' || orderStatus === 'Cold Box Packed';

  // Calculate animated position along route
  const animatedPosition = isOutForDelivery && riderLocation && storeLocation
    ? {
        latitude: interpolate(
          animationProgress.value,
          [0, 1],
          [storeLocation.latitude, riderLocation.latitude]
        ),
        longitude: interpolate(
          animationProgress.value,
          [0, 1],
          [storeLocation.longitude, riderLocation.longitude]
        ),
      }
    : riderLocation;

  const initialRegion = storeLocation
    ? {
        latitude: storeLocation.latitude,
        longitude: storeLocation.longitude,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      }
    : deliveryLocation
    ? {
        latitude: deliveryLocation.latitude,
        longitude: deliveryLocation.longitude,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      }
    : undefined;

  const animatedMarkerStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: interpolate(animationProgress.value, [0, 1], [1, 1.1]) },
    ],
  }));

  if (!initialRegion) {
    return (
      <View style={styles.mapPlaceholder}>
        <Text style={styles.placeholderText}>Location unavailable</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={initialRegion}
        showsUserLocation={false}
        showsMyLocationButton={false}
        zoomEnabled={true}
        scrollEnabled={true}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
      >
        {/* Route polyline from store to delivery */}
        {storeLocation && deliveryLocation && (
          <Polyline
            coordinates={[
              storeLocation,
              ...(isOutForDelivery && riderLocation ? [riderLocation] : [deliveryLocation]),
            ]}
            strokeColor={theme.colors.primary}
            strokeWidth={3}
            geodesic={true}
            lineDashPattern={[10, 5]}
          />
        )}

        {/* Store marker */}
        {storeLocation && (
          <Marker
            coordinate={storeLocation}
            anchor={{ x: 0.5, y: 1 }}
            title="Partner Shop"
          >
            <View style={styles.storeMarker}>
              <View style={styles.storeMarkerInner} />
            </View>
          </Marker>
        )}

        {/* Animated rider marker */}
        {animatedPosition && isOutForDelivery && (
          <Marker
            coordinate={animatedPosition}
            anchor={{ x: 0.5, y: 1 }}
            title="Delivery Partner"
            tracksViewChanges={false}
          >
            <Animated.View style={[styles.riderMarker, animatedMarkerStyle]}>
              <Truck size={20} color="#ffffff" />
            </Animated.View>
          </Marker>
        )}

        {/* Delivery location marker */}
        <Marker
          coordinate={deliveryLocation}
          anchor={{ x: 0.5, y: 1 }}
          title="Delivery Address"
        >
          <View style={styles.deliveryMarker}>
            <View style={styles.deliveryMarkerInner} />
            <MapPin size={12} color="#ffffff" />
          </View>
        </Marker>
      </MapView>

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
    ...StyleSheet.absoluteFill,
  },
  mapPlaceholder: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceSubtle,
  },
  placeholderText: {
    color: theme.colors.textMuted,
    fontSize: 14,
  },
  storeMarker: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  storeMarkerInner: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#ffffff',
  },
  riderMarker: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  deliveryMarker: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.colors.emerald,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deliveryMarkerInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#ffffff',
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
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 2,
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