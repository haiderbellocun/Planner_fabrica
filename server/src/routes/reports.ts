import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { reportsAccessMiddleware } from '../middleware/permissions.js';
import {
  getOverview,
  getProjectsProgress,
  getProjectsTimeline,
  getTeamPerformance,
  getTeamCapacity,
  getMaterialProduction,
  getTimeDistribution,
  getWorkflowTransitions,
  getWorkloadByCargo,
  getProjectCategoriesSummary,
  getTasksWeeklyTrend,
  getUserMiniReport,
  getTeamMonthlyCompletion,
  getTeamByCargo,
  getWeeklyByCargo,
  getUnassignedMaterials,
  getIndividualPerformance,
  getTimeByPhase,
  getTasksDetail,
  getOntimeByEquipo,
  getPersonMetrics,
  getCapacityForecast,
  getThroughput,
  getProductionByPerson,
  getContentOverview,
  getUserLocations,
  getProjectUtilization,
  getProjectUtilizationDetail,
  getProductionCapacity,
  getPeopleWorkload,
} from '../controllers/reportsController.js';
import { getCapacidadFuentes } from '../controllers/capacidadFuentesController.js';
import { getCapacidadTablero } from '../controllers/capacidadTableroController.js';

const router = Router();

// All report endpoints require authentication and admin or project_leader role
router.use(authMiddleware);
router.use(reportsAccessMiddleware);

router.get('/overview', getOverview);
router.get('/projects-progress', getProjectsProgress);
router.get('/projects-timeline', getProjectsTimeline);
router.get('/team-performance', getTeamPerformance);
router.get('/team-capacity', getTeamCapacity);
router.get('/material-production', getMaterialProduction);
router.get('/time-distribution', getTimeDistribution);
router.get('/workflow-transitions', getWorkflowTransitions);
router.get('/workload-by-cargo', getWorkloadByCargo);
router.get('/project-categories', getProjectCategoriesSummary);
router.get('/tasks-weekly-trend', getTasksWeeklyTrend);
router.get('/user-mini-report/:userId', getUserMiniReport);
router.get('/team-monthly-completion', getTeamMonthlyCompletion);
router.get('/team-by-cargo', getTeamByCargo);
router.get('/weekly-by-cargo', getWeeklyByCargo);
router.get('/unassigned-materials', getUnassignedMaterials);
router.get('/individual-performance', getIndividualPerformance);
router.get('/time-by-phase', getTimeByPhase);
router.get('/tasks-detail', getTasksDetail);
router.get('/ontime-by-equipo', getOntimeByEquipo);
router.get('/person-metrics', getPersonMetrics);
router.get('/capacity-forecast', getCapacityForecast);
router.get('/throughput', getThroughput);
router.get('/production-by-person', getProductionByPerson);
router.get('/content-overview', getContentOverview);
router.get('/user-locations', getUserLocations);
router.get('/project-utilization', getProjectUtilization);
router.get('/project-utilization/:projectId', getProjectUtilizationDetail);
router.get('/production-capacity', getProductionCapacity);
router.get('/people-workload', getPeopleWorkload);
router.get('/capacidad-fuentes', getCapacidadFuentes);
router.get('/capacidad-tablero', getCapacidadTablero);

export default router;
