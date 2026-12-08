import {
  Controller,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { FindManyOptions } from 'typeorm';
import { CrudController } from 'src/common/crud/crud.controller';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { CompteDetailService } from '../services/compte-detail.service';
import { CreateCompteDetailDto } from '../dto/create-compte-detail.dto';
import { UpdateCompteDetailDto } from '../dto/update-compte-detail.dto';
import { CompteDetail } from '../entities/compte-detail.entity';

@ApiTags('Métier Flux Financier - CompteDetail')
@Controller('compte-detail')
@UseGuards(RolesGuard)
export class CompteDetailController extends CrudController<CompteDetail, CreateCompteDetailDto, UpdateCompteDetailDto> {
  constructor(private readonly compteDetailService: CompteDetailService) {super(compteDetailService);}

protected buildOptions(query: any): FindManyOptions<CompteDetail> {
          const baseSort: any = {createdAt: 'ASC'};// Tri par défaut
             const options: FindManyOptions<CompteDetail> = {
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
       if (query.compteId) {
        baseWhere.compte = { id: parseInt(query.compteId, 10) };
      }
    

      options.where = baseWhere;
      console.log("options:", options);
      
          
      return options;
    }

}