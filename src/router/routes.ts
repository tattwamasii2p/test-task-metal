import type { RouteRecordRaw } from 'vue-router';
import { ORDER_ID } from '@/domain/constants';

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: { name: 'order', params: { id: ORDER_ID } },
  },
  {
    path: '/orders/:id',
    component: () => import('@/layouts/MainLayout.vue'),
    children: [
      {
        path: '',
        name: 'order',
        component: () => import('@/pages/OrderPage.vue'),
      },
    ],
  },
  {
    path: '/:catchAll(.*)*',
    name: 'not-found',
    component: () => import('@/pages/ErrorNotFound.vue'),
  },
];

export default routes;
