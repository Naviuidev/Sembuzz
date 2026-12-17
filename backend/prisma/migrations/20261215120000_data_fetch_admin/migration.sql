CREATE TABLE `data_fetch_admins` (
    `id` VARCHAR(191) NOT NULL,
    `platformUserId` VARCHAR(191) NOT NULL,
    `loginId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password` VARCHAR(191) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `isFirstLogin` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `data_fetch_admins_platformUserId_key`(`platformUserId`),
    UNIQUE INDEX `data_fetch_admins_loginId_key`(`loginId`),
    INDEX `data_fetch_admins_email_idx`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `data_fetch_admins` ADD CONSTRAINT `data_fetch_admins_platformUserId_fkey` FOREIGN KEY (`platformUserId`) REFERENCES `platform_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
