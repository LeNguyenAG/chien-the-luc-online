<script setup>
import { t } from '../i18n/index.js';
</script>

<template>
  <div class="loading-state" role="status">
    <span class="spinner" />
    <p>{{ t('app.loadingDispatch') }}</p>
  </div>
</template>
