import type { ComponentType } from 'react'
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { MainLayout } from '@/components/layout/MainLayout'
import { RouteError } from '@/components/shared/RouteError'
import { GuestOnly, RequireAuth } from '@/features/auth/RequireAuth'
import { paths, type RouteHandle } from './routes'

type PageModule = { default: ComponentType }

/** Lazy route: each screen is its own chunk and loads on first visit. */
function page(load: () => Promise<PageModule>, handle: RouteHandle): RouteObject {
  return {
    handle,
    lazy: async () => ({ Component: (await load()).default }),
  }
}

const historyCrumb = { to: paths.inspections, title: { ar: 'سجل الفحوصات', en: 'Inspection history' } }
const reportsCrumb = { to: paths.reports, title: { ar: 'التقارير', en: 'Reports' } }

const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    hydrateFallbackElement: <div className="min-h-dvh bg-canvas" />,
    children: [
      { index: true, element: <Navigate to={paths.dashboard} replace /> },

      // Authentication (screens 01, 07, 07b, 08): no app shell, only for signed-out users.
      {
        element: <GuestOnly />,
        children: [
          {
            element: <AuthLayout />,
            errorElement: <RouteError />,
            children: [
              {
                path: paths.login,
                ...page(() => import('@/features/auth/pages/LoginPage'), {
                  title: { ar: 'تسجيل الدخول', en: 'Sign in' },
                  figma: '01 — 6:2',
                }),
              },
              {
                path: paths.forgotPassword,
                ...page(() => import('@/features/auth/pages/ForgotPasswordPage'), {
                  title: { ar: 'نسيت كلمة المرور', en: 'Forgot password' },
                  figma: '07 — 38:2065, 07b — 38:2328',
                }),
              },
              {
                path: paths.resetPassword,
                ...page(() => import('@/features/auth/pages/ResetPasswordPage'), {
                  title: { ar: 'تعيين كلمة مرور جديدة', en: 'Reset password' },
                  figma: '08 — 38:2588',
                }),
              },
            ],
          },
        ],
      },

      // App screens: sidebar + topbar shell, signed-in users only.
      {
        element: <RequireAuth />,
        children: [
          {
            element: <MainLayout />,
            children: [
              {
                // Errors inside a page render within the shell.
                errorElement: <RouteError />,
                children: [
                  {
                    path: paths.dashboard,
                    ...page(() => import('@/features/dashboard/pages/DashboardPage'), {
                      title: { ar: 'لوحة التحكم', en: 'Dashboard' },
                      figma: '02 — 8:202',
                    }),
                  },
                  {
                    path: paths.inspections,
                    ...page(() => import('@/features/inspections/pages/InspectionHistoryPage'), {
                      title: { ar: 'سجل الفحوصات', en: 'Inspection history' },
                      figma: '05 — 12:1257',
                    }),
                  },
                  {
                    path: paths.newInspection,
                    ...page(() => import('@/features/image-upload/pages/NewInspectionPage'), {
                      title: { ar: 'فحص جديد', en: 'New inspection' },
                      figma: '03 — 9:613',
                    }),
                  },
                  {
                    path: '/inspections/:inspectionId',
                    ...page(() => import('@/features/inspections/pages/InspectionDetailsPage'), {
                      title: { ar: 'نتائج التحليل', en: 'Analysis results' },
                      figma: '04 — 11:924, 11 — 42:3249, 12 — 42:3425',
                      parent: historyCrumb,
                      crumbParam: 'inspectionId',
                    }),
                  },
                  {
                    path: paths.reports,
                    ...page(() => import('@/features/reports/pages/ReportsPage'), {
                      title: { ar: 'التقارير', en: 'Reports' },
                      figma: '10 — 40:2832',
                    }),
                  },
                  {
                    path: '/reports/:reportId',
                    ...page(() => import('@/features/reports/pages/ReportPage'), {
                      title: { ar: 'تقرير الفحص', en: 'Inspection report' },
                      figma: '06 — 13:1651',
                      parent: reportsCrumb,
                      crumbParam: 'reportId',
                    }),
                  },
                  {
                    path: paths.settings,
                    ...page(() => import('@/features/settings/pages/SettingsPage'), {
                      title: { ar: 'الإعدادات', en: 'Settings' },
                      figma: '09 — 39:2619',
                    }),
                  },
                  // Internal design-system preview for comparing components with Figma. Development builds only.
                  ...(import.meta.env.DEV
                    ? [
                        {
                          path: '/design-system',
                          ...page(() => import('@/design-system/DesignSystemPage'), {
                            title: { ar: 'نظام التصميم', en: 'Design system' },
                            figma: 'Design System page — 4:2, 36:277',
                          }),
                        },
                      ]
                    : []),
                  {
                    path: '*',
                    ...page(() => import('@/components/shared/NotFoundPage'), {
                      title: { ar: 'الصفحة غير موجودة', en: 'Page not found' },
                      figma: 'Not in Figma',
                    }),
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
