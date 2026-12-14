import { Module } from '@nestjs/common';
import { GenreCatalogService } from '@/application/services/genre-catalog.service';
import { LookupRecipeArtworkUseCase } from '@/application/use-cases/lookup-recipe-artwork.use-case';
import { SearchArtistsUseCase } from '@/application/use-cases/search-artists.use-case';
import { SearchTracksUseCase } from '@/application/use-cases/search-tracks.use-case';
import { ArtistsController } from '@/presentation/controllers/artists.controller';
import { GenresController } from '@/presentation/controllers/genres.controller';
import { RecipeArtworkController } from '@/presentation/controllers/recipe-artwork.controller';
import { TracksController } from '@/presentation/controllers/tracks.controller';

@Module({
  controllers: [
    ArtistsController,
    TracksController,
    GenresController,
    RecipeArtworkController,
  ],
  providers: [
    SearchArtistsUseCase,
    SearchTracksUseCase,
    GenreCatalogService,
    LookupRecipeArtworkUseCase,
  ],
  exports: [GenreCatalogService],
})
export class CatalogModule {}
