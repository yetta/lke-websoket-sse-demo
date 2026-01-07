<template>
  <van-config-provider theme-vars-scope="global" :theme-vars="themeVars">
    <ChatView />
  </van-config-provider>
</template>

<script setup>
import { ref } from 'vue';
import ChatView from './views/ChatView.vue';

const themeVars = {
  primaryColor: '#ff8200',
};
</script>

<style>
/* Global reset or styles if needed */
body {
    background-color: #f7f8fa;
}
</style>
