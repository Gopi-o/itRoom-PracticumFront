<template>
  <section class="cabinet-page">
    <div class="cabinet-page-heading">
      <div>
        <p class="eyebrow eyebrow-dark">Заказчик</p>
        <h1>Спецтехника</h1>
        <p>Посмотрите водителей и доступную технику на карте, затем отправьте заказ.</p>
      </div>
    </div>
    <article class="customer-fleet-card">
      <div class="customer-fleet-symbol" aria-hidden="true">↗</div>
      <div>
        <h2>Найти водителя</h2>
        <p>На карте отображаются водители, вышедшие на линию. Выберите технику и укажите маршрут.</p>
      </div>
      <RouterLink class="button button-yellow" to="/carshare">Открыть карту →</RouterLink>
    </article>
  </section>
</template>
