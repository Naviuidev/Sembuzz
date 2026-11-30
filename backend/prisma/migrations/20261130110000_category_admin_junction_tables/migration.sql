-- Junction tables for category/subcategory admin many-to-many (required by master-admin school overview).
CREATE TABLE IF NOT EXISTS `category_admin_categories` (
    `id` VARCHAR(36) NOT NULL,
    `categoryAdminId` VARCHAR(36) NOT NULL,
    `categoryId` VARCHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `category_admin_categories_categoryAdminId_categoryId_key`(`categoryAdminId`, `categoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sub_category_admin_sub_categories` (
    `id` VARCHAR(36) NOT NULL,
    `subCategoryAdminId` VARCHAR(36) NOT NULL,
    `subCategoryId` VARCHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `sub_category_admin_sub_categories_subCategoryAdminId_subCategoryId_key`(`subCategoryAdminId`, `subCategoryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Backfill from legacy single-category columns when junction rows are missing.
INSERT INTO `category_admin_categories` (`id`, `categoryAdminId`, `categoryId`, `createdAt`)
SELECT UUID(), `id`, `categoryId`, `createdAt`
FROM `category_admins`
WHERE `categoryId` IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM `category_admin_categories` cac WHERE cac.`categoryAdminId` = `category_admins`.`id`
  );

INSERT INTO `sub_category_admin_sub_categories` (`id`, `subCategoryAdminId`, `subCategoryId`, `createdAt`)
SELECT UUID(), `id`, `subCategoryId`, `createdAt`
FROM `sub_category_admins`
WHERE `subCategoryId` IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM `sub_category_admin_sub_categories` sasc WHERE sasc.`subCategoryAdminId` = `sub_category_admins`.`id`
  );