import { useEffect, useRef } from 'react';
import { getSocket } from '../services/socket';

// Subscribes to a socket event for as long as the component is mounted.
// Waits for the socket to exist, which can be a moment after sign-in.
export default function useSocketEvent(event, handler) {
  const ref = useRef(handler);
  ref.current = handler;

  useEffect(() => {
    let socket = null;
    let timer = null;
    const fn = (data) => ref.current(data);

    const attach = () => {
      socket = getSocket();
      if (socket) socket.on(event, fn);
      else timer = setTimeout(attach, 300);
    };
    attach();

    return () => {
      clearTimeout(timer);
      if (socket) socket.off(event, fn);
    };
  }, [event]);
}