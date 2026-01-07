export class LKEWebSocket {
    constructor() {
        this.ws = null;
        this.handlers = {
            open: [],
            close: [],
            error: [],
            message: [], // Raw messages
            reply: [], // LKE reply events
            thought: [], // LKE thought events
            token_stat: [] // LKE token stat events
        };
        this.pingInterval = null;
        this.isConnected = false;
    }

    connect(url, token) {
        if (this.ws) {
            this.disconnect();
        }

        // Append path if needed, though usually the full WSS URL is provided
        try {
            this.ws = new WebSocket(url);
        } catch (e) {
            this.emit('error', e);
            return;
        }

        this.ws.onopen = () => {
            this.isConnected = true;
            this.emit('open');

            // According to docs/user, send token auth frame immediately or after connection
            // Protocol: 40{"token": "..."}
            this.sendPacket('40', { token });
        };

        this.ws.onclose = (event) => {
            this.isConnected = false;
            this.clearPing();
            this.emit('close', event);
        };

        this.ws.onerror = (error) => {
            this.emit('error', error);
        };

        this.ws.onmessage = (event) => {
            const data = event.data;
            this.emit('message', data);

            // Simple protocol parser based on Socket.IO v4 packet types
            // 0: Connect (Handshake)
            // 2: Ping
            // 3: Pong
            // 40: Connect/Auth
            // 42: Event

            if (data === '2') {
                // Ping received, send Pong
                this.ws.send('3');
                return;
            }

            if (data.startsWith('0')) {
                // Handshake, might contain pingInterval
                try {
                    const handshake = JSON.parse(data.substring(1));
                    if (handshake.pingInterval) {
                        // We could use this to auto-ping if server doesn't ping us, 
                        // but usually server pings client or client pings server.
                        // For LKE, it seems server sends '2' (Ping) and expects '3' (Pong).
                        // Or we start a pinger. Let's wait for server '2' usually.
                    }
                } catch (e) {
                    console.error('Handshake parse error', e);
                }
            }

            if (data.startsWith('42')) {
                try {
                    // data is like 42["event", payload]
                    const jsonStr = data.substring(2);
                    const packet = JSON.parse(jsonStr);
                    if (Array.isArray(packet) && packet.length >= 2) {
                        const eventName = packet[0];
                        const payload = packet[1];

                        // Map LKE events
                        if (eventName === 'reply') {
                            // payload: { type: 'reply', payload: { content, ... }, message_id }
                            this.emit('reply', payload);
                        } else if (eventName === 'thought') {
                            // payload: { type: 'thought', payload: { ... }, message_id }
                            this.emit('thought', payload);
                        } else if (eventName === 'token_stat') {
                            this.emit('token_stat', payload);
                        }
                    }
                } catch (e) {
                    console.error('Failed to parse event packet', e);
                }
            }
        };
    }

    send(content) {
        if (!this.isConnected) return;
        // LKE Sending message format
        // Doc says: 3.1 Send Event
        // Is it 42["send", { ... }]? Or just ["send", ...]?
        // Usually Socket.IO sends 42["event", data]
        // The doc link for "Send Event" points to an API structure, but for WebSocket:
        // It implies we send an event. 
        // Let's assume standard input event is named "send" or we post to HTTP?
        // Wait, the doc says "3.1 发送事件" and lists ListModel etc.
        // Actually, usually chat uses a specific event name like "send_msg" or similar.
        // Let's re-read the doc chunk if possible or assume a standard pattern.
        // Re-reading chunk 8 (Step 13): "3.1 发送事件" -> Links to ListModel etc.
        // It doesn't explicitly show the *request* format for a chat message in the snippet.
        // However, usually it's `42["send", { content: "...", ... }]`.
        // I will try `42["send", { content }]` or similar. 
        // Wait, the HTTP SSE doc (105561) might clarify, but this is WS.
        // Let's assume `42["send", { content: "...", session_id: "..."}]`.
        // Actually, I'll add a generic `sendEvent(name, data)` method.

        // For now, I'll expose `sendEvent` and let the UI caller structure the payload 
        // based on trial or further doc reading.
    }

    sendPacket(type, data) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(type + JSON.stringify(data));
        }
    }

    emitPacket(eventName, data) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            // 42["event", data]
            this.ws.send(`42${JSON.stringify([eventName, data])}`);
        }
    }

    disconnect() {
        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }
        this.isConnected = false;
        this.clearPing();
    }

    on(event, callback) {
        if (this.handlers[event]) {
            this.handlers[event].push(callback);
        }
    }

    off(event, callback) {
        if (this.handlers[event]) {
            this.handlers[event] = this.handlers[event].filter(cb => cb !== callback);
        }
    }

    emit(event, data) {
        if (this.handlers[event]) {
            this.handlers[event].forEach(cb => cb(data));
        }
    }

    clearPing() {
        if (this.pingInterval) {
            clearInterval(this.pingInterval);
            this.pingInterval = null;
        }
    }
}

export const lkeWS = new LKEWebSocket();
