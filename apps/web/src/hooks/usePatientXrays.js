import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

const getToken = () => sessionStorage.getItem("dental_token");

export function usePatientXraysList(patientId) {
  return useQuery({
    queryKey: ['patient-xrays', patientId],
    queryFn: async () => {
      const res = await fetch(`/api/patients/${patientId}/xrays`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error('Failed to fetch X-Rays');
      const data = await res.json();
      return data.xrays || [];
    },
    enabled: !!patientId,
  });
}

export function useSecureImage(xrayId) {
  const objectUrlRef = useRef(null);

  const query = useQuery({
    queryKey: ['secure-xray-image', xrayId],
    queryFn: async () => {
      const res = await fetch(`/api/files/xrays/${xrayId}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      
      if (!res.ok) {
        const errorText = await res.text().catch(() => 'Unknown error');
        throw new Error(`Failed to load image (${res.status}): ${errorText}`);
      }
      
      const contentType = res.headers.get('Content-Type') || '';
      if (!contentType.startsWith('image/')) {
        throw new Error(`Server returned non-image content: ${contentType}`);
      }

      const blob = await res.blob();
      
      // Revoke previous object URL to prevent memory leaks
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      return url;
    },
    enabled: !!xrayId,
    staleTime: 1000 * 60 * 30, // 30 minutes
    gcTime: 1000 * 60 * 60,    // 1 hour
    retry: 2,
  });

  // Clean up object URL on unmount
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  return query;
}
