<script setup lang="ts">
const questions = [
  {
    question: 'Как заказать перевозку?',
    answer: 'Укажите маршрут и тип техники в форме поиска. После отправки заявки можно выбрать подходящего исполнителя и согласовать условия.',
  },
  {
    question: 'Как формируется стоимость?',
    answer: 'Стоимость рассчитывается по тарифу выбранной техники. Итоговые условия и дополнительные услуги согласуются до подтверждения заказа.',
  },
  {
    question: 'Можно ли заказать несколько услуг?',
    answer: 'Да. В заявке можно указать несколько задач и согласовать с исполнителем подходящий набор услуг.',
  },
  {
    question: 'Как водителю получать заказы?',
    answer: 'Создайте аккаунт водителя, добавьте технику и выходите на линию — доступные заказы появятся в личном кабинете.',
  },
];
</script>

<template>
  <section class="faq-section section-wrap">
    <div class="faq-heading">
      <p class="eyebrow eyebrow-dark">Подскажем</p>
      <h2>Частые вопросы</h2>
      <p>Не нашли ответ? <RouterLink to="/carshare">Закажите технику на карте.</RouterLink></p>
    </div>
    <div class="faq-list">
      <details v-for="(item, index) in questions" :key="item.question" :open="index === 0">
        <summary>
          {{ item.question }}
          <span aria-hidden="true"></span>
        </summary>
        <p>{{ item.answer }}</p>
      </details>
    </div>
  </section>
</template>
