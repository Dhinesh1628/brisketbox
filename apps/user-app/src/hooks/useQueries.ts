import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import type { Product } from '@brisketbox/shared';

// Query keys
export const queryKeys = {
  products: ['products'] as const,
  product: (id: string) => ['products', id] as const,
  categories: ['categories'] as const,
  orders: ['orders'] as const,
  order: (id: string) => ['orders', id] as const,
  deliverySlots: ['deliverySlots'] as const,
  expressDelivery: (pincode: string) => ['express', pincode] as const,
  user: ['user'] as const,
  cart: ['cart'] as const,
  coupons: ['coupons'] as const,
};

// Products
export function useProducts() {
  return useQuery({
    queryKey: queryKeys.products,
    queryFn: () => api.getProducts(),
    staleTime: 1000 * 60 * 10, // 10 minutes - catalog doesn't change often
  });
}

export function useProduct(id: string) {
  return useQuery({
    queryKey: queryKeys.product(id),
    queryFn: () => api.getProduct(id),
    enabled: !!id,
  });
}

// Delivery slots
export function useDeliverySlots() {
  return useQuery({
    queryKey: queryKeys.deliverySlots,
    queryFn: () => api.getDeliverySlots(),
    staleTime: 1000 * 60 * 5, // 5 minutes
    refetchInterval: 1000 * 60 * 5, // Refetch every 5 minutes
  });
}

// Express delivery availability
export function useExpressDelivery(pincode: string) {
  return useQuery({
    queryKey: queryKeys.expressDelivery(pincode),
    queryFn: () => api.getExpress(pincode),
    enabled: /^[0-9]{6}$/.test(pincode),
    staleTime: 1000 * 60 * 5,
  });
}

// Orders
export function useOrders() {
  return useQuery({
    queryKey: queryKeys.orders,
    queryFn: () => api.getMyOrders(),
    staleTime: 1000 * 60 * 2, // 2 minutes
  });
}

export function useOrder(id: string) {
  return useQuery({
    queryKey: queryKeys.order(id),
    queryFn: () => api.getOrderById(id),
    enabled: !!id,
    refetchInterval: (query) => {
      const order = query.state.data;
      if (!order) return false;
      const status = String(order.orderStatus || order.status || '').toUpperCase();
      return !['DELIVERED', 'CANCELLED', 'COOLER_RETURNED'].includes(status) ? 10000 : false;
    },
  });
}

// Mutations
export function useCreateOrder() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (payload: any) => api.createOrder(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.orders });
      queryClient.invalidateQueries({ queryKey: queryKeys.cart });
    },
  });
}

export function useCreatePaymentOrder() {
  return useMutation({
    mutationFn: (payload: any) => api.createPaymentOrder(payload),
  });
}

export function useVerifyPayment() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: any) => api.verifyPayment(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.orders });
      queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      queryClient.invalidateQueries({ queryKey: queryKeys.user });
    },
  });
}

// Prefetch helpers
export function usePrefetchProduct() {
  const queryClient = useQueryClient();
  
  return (id: string) => {
    queryClient.prefetchQuery({
      queryKey: queryKeys.product(id),
      queryFn: () => api.getProduct(id),
      staleTime: 1000 * 60 * 10,
    });
  };
}

export function usePrefetchProducts() {
  const queryClient = useQueryClient();
  
  return () => {
    queryClient.prefetchQuery({
      queryKey: queryKeys.products,
      queryFn: () => api.getProducts(),
      staleTime: 1000 * 60 * 10,
    });
  };
}

// Optimistic updates for cart
export function useOptimisticCart() {
  const queryClient = useQueryClient();
  
  const addToCart = (product: Product, quantity: number) => {
    queryClient.setQueryData(queryKeys.cart, (old: any) => {
      if (!old) return { items: [{ product, quantity }] };
      const existing = old.items.find((i: any) => i.product.id === product.id);
      if (existing) {
        return {
          ...old,
          items: old.items.map((i: any) =>
            i.product.id === product.id ? { ...i, quantity: i.quantity + quantity } : i
          ),
        };
      }
      return { ...old, items: [...old.items, { product, quantity }] };
    });
  };
  
  const removeFromCart = (productId: string) => {
    queryClient.setQueryData(queryKeys.cart, (old: any) => {
      if (!old) return old;
      return { ...old, items: old.items.filter((i: any) => i.product.id !== productId) };
    });
  };
  
  const updateQuantity = (productId: string, quantity: number) => {
    queryClient.setQueryData(queryKeys.cart, (old: any) => {
      if (!old) return old;
      if (quantity <= 0) {
        return { ...old, items: old.items.filter((i: any) => i.product.id !== productId) };
      }
      return {
        ...old,
        items: old.items.map((i: any) =>
          i.product.id === productId ? { ...i, quantity } : i
        ),
      };
    });
  };
  
  return { addToCart, removeFromCart, updateQuantity };
}