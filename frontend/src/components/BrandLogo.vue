<script setup lang="ts">
import logoUrl from "../assets/logo.svg";
</script>

<template>
  <img class="brand-logo" :src="logoUrl" width="512" height="512" alt="" aria-hidden="true" />
</template>

<style scoped>
.brand-logo { display: block; width: 100%; height: 100%; object-fit: contain; flex-shrink: 0; }
</style>
