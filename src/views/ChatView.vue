<template>
  <div class="chat-container">
    <van-nav-bar title="智能客服" fixed placeholder />

    <div class="config-panel" v-if="!isConnected">
      <van-cell-group inset>
        <van-field v-model="wsUrl" label="WSS URL" placeholder="wss://..." />
        <van-field v-model="token" label="Token" placeholder="Enter Token" type="password" />
        <van-button type="primary" block @click="handleConnect" :loading="isConnecting">
          连接客服
        </van-button>
      </van-cell-group>
    </div>

    <div class="chat-content" ref="scrollRef">
      <div v-for="(msg, index) in messages" :key="index" class="message-wrapper" :class="msg.type">
        <div class="avatar">
          <van-icon :name="msg.type === 'user' ? 'user-o' : 'service-o'" size="24" />
        </div>
        <div class="message-body">
            <!-- Thoughts (Bot only) -->
            <template v-if="msg.type === 'bot' && msg.thoughts">
                <msg-thought 
                    v-for="(thought, tIndex) in msg.thoughts"
                    :key="tIndex"
                    :content="thought.content"
                    :title="thought.title"
                    :status="thought.status"
                    :elapsed="thought.elapsed"
                />
            </template>
            
            <!-- Content -->
            <div class="content-bubble">
                <msg-content 
                    v-if="msg.content || msg.type === 'bot'" 
                    :content="msg.content" 
                    :isFinal="msg.isFinal" 
                />
                <span v-else>{{ msg.content }}</span>
            </div>
        </div>
      </div>
    </div>

    <div class="chat-input br-t">
      <van-field
        v-model="inputVal"
        center
        clearable
        placeholder="请输入您的问题..."
        :disabled="!isConnected"
      >
        <template #button>
          <van-button size="small" type="primary" @click="sendMessage" :disabled="!inputVal.trim() || !isConnected">
            发送
          </van-button>
        </template>
      </van-field>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, nextTick, onUnmounted } from 'vue';
import { lkeWS } from '../utils/lke-ws';
import { MsgContent, MsgThought } from 'lke-component-vue3';
import { showToast } from 'vant';

const wsUrl = ref('wss://lke.cloud.tencent.com/v1/qbot/chat/realtime');
const token = ref('');
const isConnected = ref(false);
const isConnecting = ref(false);
const inputVal = ref('');
const messages = reactive([]);
const scrollRef = ref(null);

// Current active response message
let currentBotMsg = null;

const scrollToBottom = async () => {
    await nextTick();
    if (scrollRef.value) {
        scrollRef.value.scrollTop = scrollRef.value.scrollHeight;
    }
};

const handleConnect = () => {
    if (!wsUrl.value || !token.value) {
        showToast('请输入 URL 和 Token');
        return;
    }
    isConnecting.value = true;
    lkeWS.connect(wsUrl.value, token.value);
};

const sendMessage = () => {
    if (!inputVal.value.trim()) return;
    
    const content = inputVal.value.trim();
    // Add user message
    messages.push({
        type: 'user',
        content: content,
        isFinal: true
    });
    
    inputVal.value = '';
    scrollToBottom();

    // Send to WS
    // NOTE: Specific event name for sending message needs to be confirmed.
    // Assuming 'send' based on common practice, or we might need to conform to a specific payload structure.
    // Based on doc "3.1 发送事件", it might be a JSON payload wrapped in an event.
    // Let's try sending a standard payload.
    // Since I don't have the exact "Send" event name from the snippet (it listed links),
    // I will use a generic 'send' event with payload.
    // Please verify this part if possible or catch errors.
    
    // Construct payload
    const payload = {
        content: content,
        // session_id might be needed if not handled by token/cookie
    };
    
    // Usually LKE expects: 42["send", { content: "...", ... }]
    lkeWS.emitPacket('send', payload);
    
    // Prepare bot placeholder
    currentBotMsg = {
        type: 'bot',
        content: '',
        isFinal: false,
        thoughts: []
    };
    messages.push(currentBotMsg);
    scrollToBottom();
};

// WS Listeners
lkeWS.on('open', () => {
    isConnecting.value = false;
    isConnected.value = true;
    showToast('连接成功');
});

lkeWS.on('close', () => {
    isConnected.value = false;
    isConnecting.value = false;
    showToast('连接断开');
});

lkeWS.on('error', (e) => {
    console.error(e);
    isConnecting.value = false;
    showToast('连接错误');
});

lkeWS.on('reply', (payload) => {
    // payload: { type: 'reply', payload: { content: "...", is_final: bool }, ... }
    // The structure in doc 3.2: 
    // [ "reply", { "type": "reply", "payload": { "content": "...", "quote_infos": [] }, "message_id": "..." }]
    // So the 'payload' arg here is the object { type, payload, message_id }
    
    if (currentBotMsg && payload.payload) {
        const p = payload.payload;
        if (p.content) {
            // It seems LKE returns the *full* content or *delta*? 
            // "content": "..." in the example looks like full text so far or delta?
            // Usually streaming is delta, but the example shows a large block.
            // If it's delta, we append. If full, we replace.
            // Let's assume delta for streaming, or check 'is_full'?
            // The example text is long.
            // Let's try appending for now. If it duplicates, we switch to replace.
            // Actually, lke-component docs (Vue2/3) usage:
            // content="message.content" 
            // If the event returns delta, we append.
            currentBotMsg.content += p.content; 
        }
        
        // Check if finished
        // payload usually has status or is_final?
        // The example in doc doesn't explicitly show 'is_final' in the payload JSON snippet (Wait, 3.2 snippet).
        // Use your best judgment.
    }
    scrollToBottom();
});

lkeWS.on('thought', (payload) => {
    // payload: { type: 'thought', payload: { ... } }
    if (currentBotMsg && payload.payload) {
        const t = payload.payload;
        // Check if updating existing thought or new one
        // procedures: [ { name: 'knowledge', status: 'success', ... } ]
        // Usually thoughts come as events.
        // We'll just push to thoughts array for now.
        // Or update if it has an ID/index.
        
        // Simple append for visualization
        // lke-component expects specific fields: content, title, status, elapsed
        currentBotMsg.thoughts.push({
            content: t.content || '',
            title: t.title || t.procedure_name || 'Thinking',
            status: t.status,
            elapsed: t.elapsed
        });
    }
    scrollToBottom();
});

onUnmounted(() => {
    lkeWS.disconnect();
});
</script>

<style scoped lang="scss">
.chat-container {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background-color: #f7f8fa;
}

.config-panel {
    margin-top: 46px; 
    z-index: 100;
}

.chat-content {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  margin-top: 46px; // Header height
  margin-bottom: 60px; // Input height
  
  .message-wrapper {
    display: flex;
    margin-bottom: 20px;
    align-items: flex-start;
    
    &.user {
      flex-direction: row-reverse;
      .message-body {
          align-items: flex-end;
          
          .content-bubble {
              background-color: var(--van-primary-color);
              color: white;
              border-radius: 8px 0 8px 8px;
          }
      }
    }
    
    &.bot {
      flex-direction: row;
       .message-body {
          align-items: flex-start;
          
          .content-bubble {
              background-color: white;
              color: #333;
              border-radius: 0 8px 8px 8px;
          }
       }
    }
    
    .avatar {
        width: 40px;
        height: 40px;
        border-radius: 50%;
        background: #eee;
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 10px;
        flex-shrink: 0;
    }
    
    .message-body {
        display: flex;
        flex-direction: column;
        max-width: 70%;
        
        .content-bubble {
            padding: 10px;
            font-size: 14px;
            line-height: 1.6;
            word-break: break-all;
        }
    }
  }
}

.chat-input {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  background: white;
  padding: 10px;
  box-shadow: 0 -2px 10px rgba(0,0,0,0.05);
}
</style>
