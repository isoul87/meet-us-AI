-- DropIndex
DROP INDEX "meetwise_documents_name_document_key";

-- AlterTable
ALTER TABLE "document_histories" ADD COLUMN     "text" TEXT;

-- AlterTable
ALTER TABLE "meetwise_documents" ADD COLUMN     "text" TEXT;
