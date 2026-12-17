<script setup lang="ts">
import { ref } from 'vue';

const conversations = [
  { id: 1, name: 'Илья Пупкин', unread: 2 },
  { id: 2, name: 'Саша Пушкин', unread: 0 },
  { id: 3, name: 'Никита Шишкин', unread: 0 },
  { id: 4, name: 'Антон Дорожин', unread: 0 },
  { id: 5, name: 'Петр Птичкин', unread: 0 },
  { id: 6, name: 'Ваня Душин', unread: 0 },
];

const activeConversation = ref<typeof conversations[number] | null>(null);
</script>

<template>
  <section class="cabinet-messages" aria-label="Сообщения">
    <div v-if="!activeConversation" class="messenger-conversations">
      <button
        v-for="conversation in conversations"
        :key="conversation.id"
        class="messenger-conversation"
        type="button"
        @click="activeConversation = conversation"
      >
        <span>{{ conversation.name }}</span>
        <span v-if="conversation.unread" class="messenger-unread">{{ conversation.unread }}</span>
      </button>
    </div>

    <section v-else class="messenger-thread" aria-label="Окно переписки">
      <header class="messenger-thread-head">
        <button
          class="messenger-back"
          type="button"
          aria-label="Назад к списку диалогов"
          @click="activeConversation = null"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m15 5-7 7 7 7" />
          </svg>
        </button>
        <strong>{{ activeConversation.name }}</strong>
      </header>

      <div class="messenger-thread-body" aria-label="Сообщения">
        <span class="messenger-bubble is-incoming" aria-hidden="true"></span>
        <span class="messenger-bubble is-outgoing" aria-hidden="true"></span>
        <span class="messenger-bubble is-incoming" aria-hidden="true"></span>
        <span class="messenger-bubble is-outgoing" aria-hidden="true"></span>
        <span class="sr-only">Переписка пока не подключена к API.</span>
      </div>

      <form class="messenger-compose" @submit.prevent>
        <button type="button" disabled aria-label="Прикрепить файл">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m9 12.5 6.7-6.7a3 3 0 0 1 4.3 4.3L10.5 19.6a5 5 0 0 1-7.1-7.1L13.6 2.3" />
          </svg>
        </button>
        <input type="text" placeholder="Сообщение" aria-label="Сообщение" disabled />
        <button type="submit" disabled aria-label="Отправить сообщение">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m22 2-7 20-4-9-9-4Z" />
            <path d="M22 2 11 13" />
          </svg>
        </button>
      </form>
    </section>
  </section>
</template>
