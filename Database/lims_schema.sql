-- SharedLims database schema only.
-- Data rows were intentionally removed to avoid publishing local user/farm records.
-- Create a database named `lims` before importing this file.

-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Dec 07, 2026 at 08:31 PM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.4.27

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `lims`
--

-- --------------------------------------------------------

--
-- Table structure for table `audit_logs`
--

CREATE TABLE `audit_logs` (
  `log_id` bigint(20) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED DEFAULT NULL,
  `action` varchar(40) NOT NULL,
  `entity_type` varchar(30) DEFAULT NULL,
  `entity_id` bigint(20) UNSIGNED DEFAULT NULL,
  `details` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`details`)),
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `audit_logs`
--

-- --------------------------------------------------------

--
-- Table structure for table `disease_cases`
--

CREATE TABLE `disease_cases` (
  `case_id` bigint(20) UNSIGNED NOT NULL,
  `livestock_id` bigint(20) UNSIGNED NOT NULL,
  `reported_by` bigint(20) UNSIGNED NOT NULL,
  `disease_name` varchar(150) NOT NULL,
  `reported_on` date NOT NULL,
  `severity` enum('MILD','MODERATE','SEVERE') NOT NULL,
  `treatment_method` text NOT NULL,
  `status` enum('WARNING','UNDER_TREATMENT','RECOVERED') NOT NULL DEFAULT 'WARNING',
  `recovered_on` date DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ;

--
-- Dumping data for table `disease_cases`
--

-- --------------------------------------------------------

--
-- Table structure for table `disease_case_attachments`
--

CREATE TABLE `disease_case_attachments` (
  `attachment_id` bigint(20) UNSIGNED NOT NULL,
  `case_id` bigint(20) UNSIGNED NOT NULL,
  `original_filename` varchar(255) NOT NULL,
  `storage_path` varchar(500) NOT NULL,
  `mime_type` enum('image/png','image/jpeg') NOT NULL,
  `file_size_bytes` int(10) UNSIGNED NOT NULL,
  `uploaded_by` bigint(20) UNSIGNED NOT NULL,
  `uploaded_at` datetime NOT NULL DEFAULT current_timestamp()
) ;

--
-- Dumping data for table `disease_case_attachments`
--

-- --------------------------------------------------------

--
-- Table structure for table `farms`
--

CREATE TABLE `farms` (
  `farm_id` bigint(20) UNSIGNED NOT NULL,
  `farm_name` varchar(150) NOT NULL,
  `address` text NOT NULL,
  `owner_name` varchar(150) NOT NULL,
  `owner_contact_number` varchar(20) NOT NULL,
  `owner_id_number` varchar(30) NOT NULL,
  `created_by` bigint(20) UNSIGNED NOT NULL,
  `updated_by` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `farms`
--

-- --------------------------------------------------------

--
-- Table structure for table `farm_locations`
--

CREATE TABLE `farm_locations` (
  `location_id` bigint(20) UNSIGNED NOT NULL,
  `farm_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(100) NOT NULL,
  `location_type` enum('BARN','PASTURE','COOP','OTHER') NOT NULL DEFAULT 'BARN'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `farm_locations`
--

-- --------------------------------------------------------

--
-- Table structure for table `generated_reports`
--

CREATE TABLE `generated_reports` (
  `report_id` bigint(20) UNSIGNED NOT NULL,
  `generated_by` bigint(20) UNSIGNED NOT NULL,
  `farm_id` bigint(20) UNSIGNED DEFAULT NULL,
  `report_type` enum('LIVESTOCK','HEALTH','VACCINATION') NOT NULL,
  `report_name` varchar(200) NOT NULL,
  `species_filter` enum('COW','GOAT','CHICKEN') DEFAULT NULL,
  `date_from` date DEFAULT NULL,
  `date_to` date DEFAULT NULL,
  `parameters` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`parameters`)),
  `file_format` enum('PDF','CSV') DEFAULT NULL,
  `file_path` varchar(500) DEFAULT NULL,
  `generated_at` datetime NOT NULL DEFAULT current_timestamp()
) ;

--
-- Dumping data for table `generated_reports`
--

-- --------------------------------------------------------

--
-- Table structure for table `health_inspections`
--

CREATE TABLE `health_inspections` (
  `inspection_id` bigint(20) UNSIGNED NOT NULL,
  `livestock_id` bigint(20) UNSIGNED NOT NULL,
  `inspected_by` bigint(20) UNSIGNED NOT NULL,
  `inspected_at` datetime NOT NULL DEFAULT current_timestamp(),
  `method` enum('MANUAL','QR_SCAN') NOT NULL DEFAULT 'MANUAL',
  `health_status` enum('HEALTHY','UNDER_OBSERVATION','SICK','UNDER_TREATMENT','QUARANTINED') NOT NULL,
  `notes` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `health_inspections`
--

-- --------------------------------------------------------

--
-- Table structure for table `health_status_history`
--

CREATE TABLE `health_status_history` (
  `history_id` bigint(20) UNSIGNED NOT NULL,
  `livestock_id` bigint(20) UNSIGNED NOT NULL,
  `old_status` enum('HEALTHY','UNDER_OBSERVATION','SICK','UNDER_TREATMENT','QUARANTINED') DEFAULT NULL,
  `new_status` enum('HEALTHY','UNDER_OBSERVATION','SICK','UNDER_TREATMENT','QUARANTINED') NOT NULL,
  `change_source` enum('MANUAL','INSPECTION','DISEASE_CASE') NOT NULL,
  `source_id` bigint(20) UNSIGNED DEFAULT NULL,
  `changed_by` bigint(20) UNSIGNED DEFAULT NULL,
  `changed_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `health_status_history`
--

-- --------------------------------------------------------

--
-- Table structure for table `livestock`
--

CREATE TABLE `livestock` (
  `livestock_id` bigint(20) UNSIGNED NOT NULL,
  `farm_id` bigint(20) UNSIGNED NOT NULL,
  `location_id` bigint(20) UNSIGNED DEFAULT NULL,
  `species` enum('COW','GOAT','CHICKEN') NOT NULL,
  `tag_code` varchar(50) NOT NULL,
  `qr_token` char(36) NOT NULL,
  `name` varchar(100) DEFAULT NULL,
  `breed` varchar(100) NOT NULL,
  `gender` enum('MALE','FEMALE') DEFAULT NULL,
  `birth_date` date NOT NULL,
  `birth_date_is_estimated` tinyint(1) NOT NULL DEFAULT 1,
  `quantity` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `acquisition_date` date NOT NULL,
  `health_status` enum('HEALTHY','UNDER_OBSERVATION','SICK','UNDER_TREATMENT','QUARANTINED') NOT NULL DEFAULT 'HEALTHY',
  `created_by` bigint(20) UNSIGNED NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  `active_tag` varchar(50) GENERATED ALWAYS AS (if(`deleted_at` is null,`tag_code`,NULL)) STORED
) ;

--
-- Dumping data for table `livestock`
--

--
-- Triggers `livestock`
--
DELIMITER $$
CREATE TRIGGER `trg_livestock_qr` BEFORE INSERT ON `livestock` FOR EACH ROW SET NEW.qr_token = IF(NEW.qr_token IS NULL OR NEW.qr_token = '', UUID(), NEW.qr_token)
$$
DELIMITER ;

-- --------------------------------------------------------

--
-- Table structure for table `notifications`
--

CREATE TABLE `notifications` (
  `notification_id` bigint(20) UNSIGNED NOT NULL,
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `category` enum('INSPECTION','VACCINATION','DISEASE_ALERT','VET','SYSTEM') NOT NULL,
  `title` varchar(150) NOT NULL,
  `message` text DEFAULT NULL,
  `related_type` varchar(30) DEFAULT NULL,
  `related_id` bigint(20) UNSIGNED DEFAULT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `read_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `notifications`
--

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `user_id` bigint(20) UNSIGNED NOT NULL,
  `full_name` varchar(150) NOT NULL,
  `email` varchar(255) NOT NULL,
  `username` varchar(50) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` enum('ADMIN','FARMER') NOT NULL DEFAULT 'FARMER',
  `farm_id` bigint(20) UNSIGNED DEFAULT NULL,
  `account_status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `last_login_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `users`
--

-- --------------------------------------------------------

--
-- Table structure for table `vaccination_appointments`
--

CREATE TABLE `vaccination_appointments` (
  `appointment_id` bigint(20) UNSIGNED NOT NULL,
  `livestock_id` bigint(20) UNSIGNED NOT NULL,
  `vaccine_type_id` bigint(20) UNSIGNED NOT NULL,
  `requested_by` bigint(20) UNSIGNED NOT NULL,
  `appointment_date` date NOT NULL,
  `appointment_time` time NOT NULL,
  `location_id` bigint(20) UNSIGNED DEFAULT NULL,
  `contact_number` varchar(20) NOT NULL,
  `notes` text DEFAULT NULL,
  `status` enum('PENDING','APPROVED','REJECTED','CANCELLED','COMPLETED') NOT NULL DEFAULT 'PENDING',
  `reviewed_by` bigint(20) UNSIGNED DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `vet_clinic_name` varchar(150) DEFAULT NULL,
  `review_remarks` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `vaccination_appointments`
--

-- --------------------------------------------------------

--
-- Table structure for table `vaccination_records`
--

CREATE TABLE `vaccination_records` (
  `vaccination_id` bigint(20) UNSIGNED NOT NULL,
  `livestock_id` bigint(20) UNSIGNED NOT NULL,
  `vaccine_type_id` bigint(20) UNSIGNED NOT NULL,
  `appointment_id` bigint(20) UNSIGNED DEFAULT NULL,
  `administered_on` date NOT NULL,
  `dosage` varchar(50) DEFAULT NULL,
  `administered_by` varchar(150) DEFAULT NULL,
  `booster_due_date` date DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `recorded_by` bigint(20) UNSIGNED NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ;

--
-- Dumping data for table `vaccination_records`
--

-- --------------------------------------------------------

--
-- Table structure for table `vaccine_types`
--

CREATE TABLE `vaccine_types` (
  `vaccine_type_id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(120) NOT NULL,
  `species` enum('COW','GOAT','CHICKEN') DEFAULT NULL,
  `booster_interval_days` int(10) UNSIGNED DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `vaccine_types`
--

-- --------------------------------------------------------

--
-- Stand-in structure for view `v_livestock_overview`
-- (See below for the actual view)
--
CREATE TABLE `v_livestock_overview` (
`livestock_id` bigint(20) unsigned
,`farm_id` bigint(20) unsigned
,`farm_name` varchar(150)
,`tag_code` varchar(50)
,`name` varchar(100)
,`species` enum('COW','GOAT','CHICKEN')
,`breed` varchar(100)
,`gender` enum('MALE','FEMALE')
,`quantity` int(10) unsigned
,`birth_date` date
,`acquisition_date` date
,`health_status` enum('HEALTHY','UNDER_OBSERVATION','SICK','UNDER_TREATMENT','QUARANTINED')
,`location_id` bigint(20) unsigned
,`age_months` bigint(21)
,`latest_weight_kg` decimal(8,2)
,`latest_weight_date` date
,`last_inspected_at` datetime
);

-- --------------------------------------------------------

--
-- Stand-in structure for view `v_vaccination_status`
-- (See below for the actual view)
--
CREATE TABLE `v_vaccination_status` (
`livestock_id` bigint(20) unsigned
,`vaccine_type_id` bigint(20) unsigned
,`administered_on` date
,`booster_due_date` date
,`status` varchar(10)
);

-- --------------------------------------------------------

--
-- Table structure for table `weight_records`
--

CREATE TABLE `weight_records` (
  `weight_id` bigint(20) UNSIGNED NOT NULL,
  `livestock_id` bigint(20) UNSIGNED NOT NULL,
  `weight_kg` decimal(8,2) NOT NULL,
  `measured_on` date NOT NULL,
  `recorded_by` bigint(20) UNSIGNED NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ;

--
-- Dumping data for table `weight_records`
--

-- --------------------------------------------------------

--
-- Structure for view `v_livestock_overview`
--
DROP TABLE IF EXISTS `v_livestock_overview`;

CREATE ALGORITHM=UNDEFINED SQL SECURITY INVOKER VIEW `v_livestock_overview`  AS SELECT `l`.`livestock_id` AS `livestock_id`, `l`.`farm_id` AS `farm_id`, `f`.`farm_name` AS `farm_name`, `l`.`tag_code` AS `tag_code`, `l`.`name` AS `name`, `l`.`species` AS `species`, `l`.`breed` AS `breed`, `l`.`gender` AS `gender`, `l`.`quantity` AS `quantity`, `l`.`birth_date` AS `birth_date`, `l`.`acquisition_date` AS `acquisition_date`, `l`.`health_status` AS `health_status`, `l`.`location_id` AS `location_id`, timestampdiff(MONTH,`l`.`birth_date`,curdate()) AS `age_months`, `w`.`weight_kg` AS `latest_weight_kg`, `w`.`measured_on` AS `latest_weight_date`, (select max(`hi`.`inspected_at`) from `health_inspections` `hi` where `hi`.`livestock_id` = `l`.`livestock_id`) AS `last_inspected_at` FROM ((`livestock` `l` join `farms` `f` on(`f`.`farm_id` = `l`.`farm_id`)) left join `weight_records` `w` on(`w`.`weight_id` = (select `wr`.`weight_id` from `weight_records` `wr` where `wr`.`livestock_id` = `l`.`livestock_id` order by `wr`.`measured_on` desc,`wr`.`weight_id` desc limit 1))) WHERE `l`.`deleted_at` is null ;

-- --------------------------------------------------------

--
-- Structure for view `v_vaccination_status`
--
DROP TABLE IF EXISTS `v_vaccination_status`;

CREATE ALGORITHM=UNDEFINED SQL SECURITY INVOKER VIEW `v_vaccination_status`  AS SELECT `v`.`livestock_id` AS `livestock_id`, `v`.`vaccine_type_id` AS `vaccine_type_id`, `v`.`administered_on` AS `administered_on`, `v`.`booster_due_date` AS `booster_due_date`, CASE WHEN `v`.`booster_due_date` is null THEN 'UP_TO_DATE' WHEN `v`.`booster_due_date` < curdate() THEN 'OVERDUE' WHEN `v`.`booster_due_date` <= curdate() + interval 30 day THEN 'DUE_SOON' ELSE 'UP_TO_DATE' END AS `status` FROM ((select `vr`.`vaccination_id` AS `vaccination_id`,`vr`.`livestock_id` AS `livestock_id`,`vr`.`vaccine_type_id` AS `vaccine_type_id`,`vr`.`appointment_id` AS `appointment_id`,`vr`.`administered_on` AS `administered_on`,`vr`.`dosage` AS `dosage`,`vr`.`administered_by` AS `administered_by`,`vr`.`booster_due_date` AS `booster_due_date`,`vr`.`notes` AS `notes`,`vr`.`recorded_by` AS `recorded_by`,`vr`.`created_at` AS `created_at`,row_number() over ( partition by `vr`.`livestock_id`,`vr`.`vaccine_type_id` order by `vr`.`administered_on` desc,`vr`.`vaccination_id` desc) AS `rn` from `vaccination_records` `vr`) `v` join `livestock` `l` on(`l`.`livestock_id` = `v`.`livestock_id` and `l`.`deleted_at` is null)) WHERE `v`.`rn` = 1 ;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `audit_logs`
--
ALTER TABLE `audit_logs`
  ADD PRIMARY KEY (`log_id`),
  ADD KEY `ix_audit_user` (`user_id`,`created_at`),
  ADD KEY `ix_audit_entity` (`entity_type`,`entity_id`);

--
-- Indexes for table `disease_cases`
--
ALTER TABLE `disease_cases`
  ADD PRIMARY KEY (`case_id`),
  ADD KEY `ix_case_livestock` (`livestock_id`),
  ADD KEY `ix_case_status` (`status`,`reported_on`),
  ADD KEY `fk_case_reporter` (`reported_by`);

--
-- Indexes for table `disease_case_attachments`
--
ALTER TABLE `disease_case_attachments`
  ADD PRIMARY KEY (`attachment_id`),
  ADD KEY `ix_attach_case` (`case_id`),
  ADD KEY `fk_attach_user` (`uploaded_by`);

--
-- Indexes for table `farms`
--
ALTER TABLE `farms`
  ADD PRIMARY KEY (`farm_id`),
  ADD UNIQUE KEY `ux_farm_owner_name` (`owner_id_number`,`farm_name`),
  ADD KEY `fk_farms_creator` (`created_by`),
  ADD KEY `fk_farms_updater` (`updated_by`);

--
-- Indexes for table `farm_locations`
--
ALTER TABLE `farm_locations`
  ADD PRIMARY KEY (`location_id`),
  ADD UNIQUE KEY `ux_location_farm_name` (`farm_id`,`name`);

--
-- Indexes for table `generated_reports`
--
ALTER TABLE `generated_reports`
  ADD PRIMARY KEY (`report_id`),
  ADD KEY `ix_reports_user` (`generated_by`,`generated_at`),
  ADD KEY `fk_report_farm` (`farm_id`);

--
-- Indexes for table `health_inspections`
--
ALTER TABLE `health_inspections`
  ADD PRIMARY KEY (`inspection_id`),
  ADD KEY `ix_inspection_livestock` (`livestock_id`,`inspected_at`),
  ADD KEY `fk_insp_user` (`inspected_by`);

--
-- Indexes for table `health_status_history`
--
ALTER TABLE `health_status_history`
  ADD PRIMARY KEY (`history_id`),
  ADD KEY `ix_status_history` (`livestock_id`,`changed_at`),
  ADD KEY `fk_hist_user` (`changed_by`);

--
-- Indexes for table `livestock`
--
ALTER TABLE `livestock`
  ADD PRIMARY KEY (`livestock_id`),
  ADD UNIQUE KEY `ux_livestock_qr` (`qr_token`),
  ADD UNIQUE KEY `ux_livestock_active_tag` (`active_tag`),
  ADD KEY `ix_livestock_farm_species` (`farm_id`,`species`),
  ADD KEY `ix_livestock_health` (`health_status`),
  ADD KEY `fk_livestock_location` (`location_id`),
  ADD KEY `fk_livestock_creator` (`created_by`);

--
-- Indexes for table `notifications`
--
ALTER TABLE `notifications`
  ADD PRIMARY KEY (`notification_id`),
  ADD KEY `ix_notif_user` (`user_id`,`is_read`,`created_at`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`user_id`),
  ADD UNIQUE KEY `ux_users_email` (`email`),
  ADD UNIQUE KEY `ux_users_username` (`username`),
  ADD KEY `ix_users_farm` (`farm_id`);

--
-- Indexes for table `vaccination_appointments`
--
ALTER TABLE `vaccination_appointments`
  ADD PRIMARY KEY (`appointment_id`),
  ADD KEY `ix_appt_livestock` (`livestock_id`),
  ADD KEY `ix_appt_calendar` (`appointment_date`,`status`),
  ADD KEY `fk_appt_vaccine` (`vaccine_type_id`),
  ADD KEY `fk_appt_requester` (`requested_by`),
  ADD KEY `fk_appt_location` (`location_id`),
  ADD KEY `fk_appt_reviewer` (`reviewed_by`);

--
-- Indexes for table `vaccination_records`
--
ALTER TABLE `vaccination_records`
  ADD PRIMARY KEY (`vaccination_id`),
  ADD KEY `ix_vacc_livestock` (`livestock_id`,`administered_on`),
  ADD KEY `ix_vacc_booster` (`booster_due_date`),
  ADD KEY `fk_vacc_vaccine` (`vaccine_type_id`),
  ADD KEY `fk_vacc_appointment` (`appointment_id`),
  ADD KEY `fk_vacc_user` (`recorded_by`);

--
-- Indexes for table `vaccine_types`
--
ALTER TABLE `vaccine_types`
  ADD PRIMARY KEY (`vaccine_type_id`),
  ADD UNIQUE KEY `ux_vaccine_name` (`name`);

--
-- Indexes for table `weight_records`
--
ALTER TABLE `weight_records`
  ADD PRIMARY KEY (`weight_id`),
  ADD KEY `ix_weight_livestock_date` (`livestock_id`,`measured_on`),
  ADD KEY `fk_weight_user` (`recorded_by`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `audit_logs`
--
ALTER TABLE `audit_logs`
  MODIFY `log_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=231;

--
-- AUTO_INCREMENT for table `disease_cases`
--
ALTER TABLE `disease_cases`
  MODIFY `case_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `disease_case_attachments`
--
ALTER TABLE `disease_case_attachments`
  MODIFY `attachment_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `farms`
--
ALTER TABLE `farms`
  MODIFY `farm_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `farm_locations`
--
ALTER TABLE `farm_locations`
  MODIFY `location_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

--
-- AUTO_INCREMENT for table `generated_reports`
--
ALTER TABLE `generated_reports`
  MODIFY `report_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `health_inspections`
--
ALTER TABLE `health_inspections`
  MODIFY `inspection_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=19;

--
-- AUTO_INCREMENT for table `health_status_history`
--
ALTER TABLE `health_status_history`
  MODIFY `history_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=20;

--
-- AUTO_INCREMENT for table `livestock`
--
ALTER TABLE `livestock`
  MODIFY `livestock_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `notifications`
--
ALTER TABLE `notifications`
  MODIFY `notification_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=47;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `user_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=15;

--
-- AUTO_INCREMENT for table `vaccination_appointments`
--
ALTER TABLE `vaccination_appointments`
  MODIFY `appointment_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `vaccination_records`
--
ALTER TABLE `vaccination_records`
  MODIFY `vaccination_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `vaccine_types`
--
ALTER TABLE `vaccine_types`
  MODIFY `vaccine_type_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `weight_records`
--
ALTER TABLE `weight_records`
  MODIFY `weight_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `audit_logs`
--
ALTER TABLE `audit_logs`
  ADD CONSTRAINT `fk_audit_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL;

--
-- Constraints for table `disease_cases`
--
ALTER TABLE `disease_cases`
  ADD CONSTRAINT `fk_case_livestock` FOREIGN KEY (`livestock_id`) REFERENCES `livestock` (`livestock_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_case_reporter` FOREIGN KEY (`reported_by`) REFERENCES `users` (`user_id`);

--
-- Constraints for table `disease_case_attachments`
--
ALTER TABLE `disease_case_attachments`
  ADD CONSTRAINT `fk_attach_case` FOREIGN KEY (`case_id`) REFERENCES `disease_cases` (`case_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_attach_user` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`user_id`);

--
-- Constraints for table `farms`
--
ALTER TABLE `farms`
  ADD CONSTRAINT `fk_farms_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`user_id`),
  ADD CONSTRAINT `fk_farms_updater` FOREIGN KEY (`updated_by`) REFERENCES `users` (`user_id`);

--
-- Constraints for table `farm_locations`
--
ALTER TABLE `farm_locations`
  ADD CONSTRAINT `fk_loc_farm` FOREIGN KEY (`farm_id`) REFERENCES `farms` (`farm_id`) ON DELETE CASCADE;

--
-- Constraints for table `generated_reports`
--
ALTER TABLE `generated_reports`
  ADD CONSTRAINT `fk_report_farm` FOREIGN KEY (`farm_id`) REFERENCES `farms` (`farm_id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_report_user` FOREIGN KEY (`generated_by`) REFERENCES `users` (`user_id`);

--
-- Constraints for table `health_inspections`
--
ALTER TABLE `health_inspections`
  ADD CONSTRAINT `fk_insp_livestock` FOREIGN KEY (`livestock_id`) REFERENCES `livestock` (`livestock_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_insp_user` FOREIGN KEY (`inspected_by`) REFERENCES `users` (`user_id`);

--
-- Constraints for table `health_status_history`
--
ALTER TABLE `health_status_history`
  ADD CONSTRAINT `fk_hist_livestock` FOREIGN KEY (`livestock_id`) REFERENCES `livestock` (`livestock_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_hist_user` FOREIGN KEY (`changed_by`) REFERENCES `users` (`user_id`) ON DELETE SET NULL;

--
-- Constraints for table `livestock`
--
ALTER TABLE `livestock`
  ADD CONSTRAINT `fk_livestock_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`user_id`),
  ADD CONSTRAINT `fk_livestock_farm` FOREIGN KEY (`farm_id`) REFERENCES `farms` (`farm_id`),
  ADD CONSTRAINT `fk_livestock_location` FOREIGN KEY (`location_id`) REFERENCES `farm_locations` (`location_id`) ON DELETE SET NULL;

--
-- Constraints for table `notifications`
--
ALTER TABLE `notifications`
  ADD CONSTRAINT `fk_notif_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE;

--
-- Constraints for table `users`
--
ALTER TABLE `users`
  ADD CONSTRAINT `fk_users_farm` FOREIGN KEY (`farm_id`) REFERENCES `farms` (`farm_id`);

--
-- Constraints for table `vaccination_appointments`
--
ALTER TABLE `vaccination_appointments`
  ADD CONSTRAINT `fk_appt_livestock` FOREIGN KEY (`livestock_id`) REFERENCES `livestock` (`livestock_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_appt_location` FOREIGN KEY (`location_id`) REFERENCES `farm_locations` (`location_id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_appt_requester` FOREIGN KEY (`requested_by`) REFERENCES `users` (`user_id`),
  ADD CONSTRAINT `fk_appt_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`user_id`),
  ADD CONSTRAINT `fk_appt_vaccine` FOREIGN KEY (`vaccine_type_id`) REFERENCES `vaccine_types` (`vaccine_type_id`);

--
-- Constraints for table `vaccination_records`
--
ALTER TABLE `vaccination_records`
  ADD CONSTRAINT `fk_vacc_appointment` FOREIGN KEY (`appointment_id`) REFERENCES `vaccination_appointments` (`appointment_id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_vacc_livestock` FOREIGN KEY (`livestock_id`) REFERENCES `livestock` (`livestock_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_vacc_user` FOREIGN KEY (`recorded_by`) REFERENCES `users` (`user_id`),
  ADD CONSTRAINT `fk_vacc_vaccine` FOREIGN KEY (`vaccine_type_id`) REFERENCES `vaccine_types` (`vaccine_type_id`);

--
-- Constraints for table `weight_records`
--
ALTER TABLE `weight_records`
  ADD CONSTRAINT `fk_weight_livestock` FOREIGN KEY (`livestock_id`) REFERENCES `livestock` (`livestock_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_weight_user` FOREIGN KEY (`recorded_by`) REFERENCES `users` (`user_id`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
