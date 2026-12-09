<?php

use App\Http\Controllers\Admin\FarmController;
use App\Http\Controllers\Admin\UserController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DiseaseController;
use App\Http\Controllers\InspectionController;
use App\Http\Controllers\LivestockController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\QrController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\VaccinationController;
use Illuminate\Support\Facades\Route;

// All URLs here start with /api (for example POST /api/login).

// Public: anyone may call these (limited to 10 tries per minute per visitor).
Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
Route::post('/login',    [AuthController::class, 'login'])->middleware('throttle:10,1');

// Logged-in users only. "active" signs out accounts that an admin has deactivated.
Route::middleware(['auth:sanctum', 'active'])->group(function () {
    Route::get('/me',      [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);

    // Livestock records (LIMS_02). Open to both roles: the controller limits farmers to their own farm.
    Route::get('/farm-locations',               [LivestockController::class, 'locations']);
    Route::get('/livestock',                    [LivestockController::class, 'index']);
    Route::post('/livestock',                   [LivestockController::class, 'store']);
    Route::get('/livestock/{id}',               [LivestockController::class, 'show'])->whereNumber('id');
    Route::patch('/livestock/{id}',             [LivestockController::class, 'update'])->whereNumber('id');
    Route::delete('/livestock/{id}',            [LivestockController::class, 'destroy'])->whereNumber('id');
    Route::get('/livestock/{id}/weights',       [LivestockController::class, 'weights'])->whereNumber('id');
    Route::post('/livestock/{id}/weights',      [LivestockController::class, 'storeWeight'])->whereNumber('id');

    // Health Management (LIMS_03_01): inspection records and the QR health check. Farmers are limited to their own farm.
    Route::get('/health/inspections/summary',   [InspectionController::class, 'summary']);
    Route::get('/health/inspections',           [InspectionController::class, 'index']);
    Route::get('/livestock/{id}/inspections',   [InspectionController::class, 'history'])->whereNumber('id');
    Route::post('/livestock/{id}/inspections',  [InspectionController::class, 'store'])->whereNumber('id');
    Route::get('/livestock/{id}/qr',            [QrController::class, 'tag'])->whereNumber('id');
    Route::post('/qr/lookup',                   [QrController::class, 'lookup'])->middleware('throttle:60,1');

    // Vaccination Records (LIMS_03_02). Farmers are limited to their own farm; approve/reject are admin-only.
    Route::get('/vaccine-types',                                  [VaccinationController::class, 'vaccineTypes']);
    Route::get('/vaccinations/summary',                           [VaccinationController::class, 'summary']);
    Route::get('/vaccinations/status',                            [VaccinationController::class, 'status']);
    Route::get('/vaccinations/appointments',                      [VaccinationController::class, 'appointments']);
    Route::get('/vaccinations/appointments/upcoming',             [VaccinationController::class, 'upcoming']);
    Route::get('/vaccinations/appointments/calendar',             [VaccinationController::class, 'calendar']);
    Route::post('/vaccinations/appointments',                     [VaccinationController::class, 'requestAppointment']);
    Route::patch('/vaccinations/appointments/{id}',               [VaccinationController::class, 'reschedule'])->whereNumber('id');
    Route::post('/vaccinations/appointments/{id}/cancel',         [VaccinationController::class, 'cancel'])->whereNumber('id');
    Route::post('/vaccinations/appointments/{id}/approve',        [VaccinationController::class, 'approve'])->whereNumber('id')->middleware('role:ADMIN');
    Route::post('/vaccinations/appointments/{id}/reject',         [VaccinationController::class, 'reject'])->whereNumber('id')->middleware('role:ADMIN');
    Route::get('/livestock/{id}/vaccinations',                    [VaccinationController::class, 'animalVaccinations'])->whereNumber('id');
    Route::post('/livestock/{id}/vaccinations',                   [VaccinationController::class, 'recordVaccination'])->whereNumber('id');

    // Disease Records (LIMS_03_03). Farmers are limited to their own farm.
    Route::get('/diseases/summary',                [DiseaseController::class, 'summary']);
    Route::get('/diseases/cases',                  [DiseaseController::class, 'index']);
    Route::post('/diseases/cases',                 [DiseaseController::class, 'store']);
    Route::get('/diseases/cases/{id}',             [DiseaseController::class, 'show'])->whereNumber('id');
    Route::patch('/diseases/cases/{id}',           [DiseaseController::class, 'update'])->whereNumber('id');
    Route::delete('/diseases/cases/{id}',          [DiseaseController::class, 'destroy'])->whereNumber('id');
    Route::post('/diseases/cases/{id}/photos',     [DiseaseController::class, 'addPhotos'])->whereNumber('id');
    Route::delete('/diseases/photos/{id}',         [DiseaseController::class, 'deletePhoto'])->whereNumber('id');
    Route::get('/diseases/photos/{id}/file',       [DiseaseController::class, 'photoFile'])->whereNumber('id');
    Route::get('/livestock/{id}/diseases',         [DiseaseController::class, 'animalCases'])->whereNumber('id');

    // Reports (LIMS_04, sketch 5.9). Farmers only ever get their own farm; the types are livestock, health, vaccination.
    Route::get('/reports/history',                 [ReportController::class, 'history']);
    Route::get('/reports/{type}',                  [ReportController::class, 'show'])->whereIn('type', ['livestock', 'health', 'vaccination']);
    Route::post('/reports/{type}/generate',        [ReportController::class, 'generate'])->whereIn('type', ['livestock', 'health', 'vaccination'])->middleware('throttle:60,1');

    // Main dashboard (sketch 5.3).
    Route::get('/dashboard',                       [DashboardController::class, 'index']);

    // Notifications (sketch 5.7). Always only the caller's own.
    Route::get('/notifications',                   [NotificationController::class, 'index']);
    Route::get('/notifications/unread-count',      [NotificationController::class, 'unreadCount']);
    Route::post('/notifications/read-all',         [NotificationController::class, 'markAllRead']);
    Route::post('/notifications/{id}/read',        [NotificationController::class, 'markRead'])->whereNumber('id');

    // ADMIN-only area (LIMS_01_03, LIMS_01_04). Farmers get 403 on every route in here.
    Route::middleware('role:ADMIN')->prefix('admin')->group(function () {
        Route::get('/ping', fn () => response()->json(['message' => 'admin area ok']));

        Route::get('/users',                    [UserController::class, 'index']);
        Route::post('/users',                   [UserController::class, 'store']);
        Route::get('/users/{id}',               [UserController::class, 'show'])->whereNumber('id');
        Route::patch('/users/{id}',             [UserController::class, 'update'])->whereNumber('id');
        Route::post('/users/{id}/deactivate',   [UserController::class, 'deactivate'])->whereNumber('id');
        Route::post('/users/{id}/activate',     [UserController::class, 'activate'])->whereNumber('id');

        Route::get('/farms',                    [FarmController::class, 'index']);
        Route::post('/farms',                   [FarmController::class, 'store']);
        Route::get('/farms/{id}',               [FarmController::class, 'show'])->whereNumber('id');
        Route::patch('/farms/{id}',             [FarmController::class, 'update'])->whereNumber('id');
    });

    // FARMER-only area. Every farmer query must filter by the farmer's own farm_id.
    Route::middleware('role:FARMER')->prefix('farmer')->group(function () {
        Route::get('/ping', fn (\Illuminate\Http\Request $r) => response()->json([
            'message' => 'farmer area ok',
            'farm_id' => $r->user()->farm_id,
        ]));
    });
});
