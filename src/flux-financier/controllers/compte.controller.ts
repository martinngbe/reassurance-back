import {
  Controller,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { FindManyOptions } from 'typeorm';
import { CrudController } from 'src/common/crud/crud.controller';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { CreateCompteDto } from '../dto/create-compte.dto';
import { UpdateCompteDto } from '../dto/update-compte.dto';
import { Compte } from '../entities/compte.entity';
import { CompteService } from '../services/compte.service';

@ApiTags('Métier Flux Financier - Compte')
@Controller('compte')
@UseGuards(RolesGuard)
export class CompteController extends CrudController<Compte, CreateCompteDto, UpdateCompteDto> {
  constructor(private readonly compteService: CompteService) {super(compteService);}

   // les quittanceCessions seront affichées par ordre de la plus récentes
   protected buildOptions(query: any): FindManyOptions<Compte> {
          const baseSort: any = {createdAt: 'ASC'};// Tri par défaut
             const options: FindManyOptions<Compte> = {
               where: {},
               order: {}, 
             };
  
      if( query.sortKey && query.sortDirection){          
          options.order ={ [query.sortKey]: `${query.sortDirection}`}
      }else {
        options.order = baseSort
      }
  
      // 3. Filtres exacts (AND)
      const baseWhere: any = {};
      // filtre sur un champs spécifique; Tableau de conditions
       if (query.quittanceId) {
        baseWhere.quittance = { id: parseInt(query.quittanceId, 10) };
      }
    

      options.where = baseWhere;
      console.log("options:", options);
      
          
      return options;
    }

}