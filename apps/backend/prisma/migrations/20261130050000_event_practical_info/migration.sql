-- Praktické údaje o akci (#543): cena, úroveň a „co s sebou“ už v tabulce jsou
-- (sloupce "price", "level", "equipment"), přibývá jen úroveň „středně pokročilí“.
ALTER TYPE "event_level" ADD VALUE IF NOT EXISTS 'intermediate' BEFORE 'advanced';
