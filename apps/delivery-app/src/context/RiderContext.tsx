import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { deliveryApi, RiderProfile } from '../services/api';

interface RiderContextType {
  /** null while the saved sign-in is being read. */
  signedIn: boolean | null;
  login: (emailOrPhone: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  profile: RiderProfile | null;
  isOnline: boolean;
  toggleDuty: () => Promise<void>;
  orders: any[];
  loading: boolean;
  /** Why the last refresh failed, or null. */
  error: string | null;
  fetchOrders: () => Promise<void>;
  markArrived: (orderId: string) => Promise<void>;
  verifyAndDeliver: (
    orderId: string,
    enteredPin: string,
    coolerReturned: boolean,
    cashAmount?: number
  ) => Promise<{ success: boolean; message?: string }>;
}

const RiderContext = createContext<RiderContextType | undefined>(undefined);

export const RiderProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [profile, setProfile] = useState<RiderProfile | null>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const clearData = useCallback(() => {
    setSignedIn(false);
    setProfile(null);
    setOrders([]);
    setError(null);
    setLoading(true);
  }, []);

  useEffect(() => {
    deliveryApi.onSignedOut = clearData;
    deliveryApi.initToken().then((token) => setSignedIn(Boolean(token)));
  }, [clearData]);

  const fetchOrders = useCallback(async () => {
    try {
      const [list, me] = await Promise.all([deliveryApi.getAssignedOrders(), deliveryApi.getProfile()]);
      setOrders(list);
      setProfile(me);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Could not refresh deliveries.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    fetchOrders();
    const interval = setInterval(fetchOrders, 10000);
    return () => clearInterval(interval);
  }, [signedIn, fetchOrders]);

  const login = async (emailOrPhone: string, password: string) => {
    await deliveryApi.login(emailOrPhone, password);
    setSignedIn(true);
  };

  const logout = async () => {
    await deliveryApi.setToken(null);
    clearData();
  };

  const isOnline = Boolean(profile?.online ?? profile?.isOnline);

  const toggleDuty = async () => {
    try {
      await deliveryApi.setOnline(!isOnline);
      await fetchOrders();
    } catch (err: any) {
      setError(err.message || 'Could not change your duty status.');
    }
  };

  const markArrived = async (orderId: string) => {
    await deliveryApi.markArrived(orderId);
    await fetchOrders();
  };

  // An order counts as delivered only when the server says so.
  const verifyAndDeliver = async (
    orderId: string,
    enteredPin: string,
    coolerReturned: boolean,
    cashAmount?: number
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      await deliveryApi.confirmHandover(orderId, enteredPin.trim(), coolerReturned, cashAmount);
    } catch (err: any) {
      return { success: false, message: err.message || 'Could not confirm the delivery. Please try again.' };
    }
    await fetchOrders();
    return { success: true };
  };

  return (
    <RiderContext.Provider
      value={{
        signedIn,
        login,
        logout,
        profile,
        isOnline,
        toggleDuty,
        orders,
        loading,
        error,
        fetchOrders,
        markArrived,
        verifyAndDeliver,
      }}
    >
      {children}
    </RiderContext.Provider>
  );
};

export const useRider = () => {
  const context = useContext(RiderContext);
  if (!context) {
    throw new Error('useRider must be used within RiderProvider');
  }
  return context;
};
