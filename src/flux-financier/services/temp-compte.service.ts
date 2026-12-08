import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { CrudService } from '../../common/crud/crud.service';
import { TempCompte } from '../entities/temp-compte.entity';
import { CompteDetail } from '../entities/compte-detail.entity';
import { Compte } from '../entities/compte.entity';
import { failure } from 'src/common/helper/response.helper';
import { ClsService } from 'nestjs-cls'; // ✅ Ajout
import { SeriesService } from 'src/series/series.service';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { Transactional, TransactionHost } from '@nestjs-cls/transactional';
import { buildContextFromFlags, EntityType } from 'src/series';
import { fail } from 'node:assert';
import { Quittance } from 'src/quittances/entities/quittance.entity';

@Injectable()
export class TempCompteService extends CrudService<TempCompte> {
  constructor(
    @InjectRepository(TempCompte) repository: Repository<TempCompte>,
    @InjectRepository(Compte)
    private readonly compteRepo: Repository<Compte>,
    @InjectRepository(CompteDetail)
    private readonly compteDetailRepo: Repository<CompteDetail>,
    private readonly dataSource: DataSource,
    private readonly cls: ClsService, // ✅ Injection
     private readonly seriesService: SeriesService, // ✅ AJOUT
     private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>,
  ) {
    super(repository);
  }

  @Transactional()
  async transfererTempCompteVersCompte(tempCompteId: number): Promise<Compte> {
              // ✅ Récupérer le userId AVANT la transaction
            const userId = this.cls.isActive() ? (this.cls.get('userId') ?? null) : null;

          /// //////////////////////////////////////////
          /// Processus de numérotation série
          /// //////////////////////////////////////////
            const tx = this.txHost.tx;
            //  Lecture de 
            // 1. Compte temporaire (relations eager désactivées : on ne veut que les colonnes)
            const tpCompte = await tx.getRepository(TempCompte).findOne({
              where: { id: tempCompteId },
                relations: { quittance: true , compteDetails:true },
                loadEagerRelations: false,
            });
            if (!tpCompte) {
                  throw new NotFoundException(failure( `Le Compte temporaire id:${tempCompteId} introuvable`));
            }

            
            // 1. Validation : quittanceId obligatoire
            if (!tpCompte.quittanceId) {
              throw new NotFoundException(failure('Le champ quittanceId est obligatoire'));
            }
        
            // 2. Charger la Quittance avec sa Police (relation eager)
            const quittance = await tx.getRepository(Quittance).findOne({
              where: { id: tpCompte.quittanceId },
              relations: { police: true },
              loadEagerRelations: false,
            });
        
            if (!quittance) {
              throw new NotFoundException(failure(`Quittance ${tpCompte.quittanceId} introuvable`));
            }
        
            if (!quittance.police) {
              throw new NotFoundException(failure(
                `La Quittance ${tpCompte.quittanceId} n'a pas de Police associée`),
              );
            }
            // 3. Déduire le contexte depuis la Police parente
            const serieContext = buildContextFromFlags(
              quittance.police.isCession,
              quittance.police.isFac,
            );

            // 4. Générer le numéro de Bordereau (BAF-26-00001 / BAT / BCF / BCT)
            const numero = await this.seriesService.nextNumero(
              EntityType.COMPTE,
              serieContext,
            );
          /// //////////////////////////////////////////
          /// FIN
          /// //////////////////////////////////////////
          const nouveauCompte = tx.getRepository(Compte).create({
              numero: numero,
              deviseId: tpCompte.deviseId,
              coursDevise: tpCompte.coursDevise.toNumber(),
              solde: tpCompte.solde.toNumber(),
              isEnNotreFaveur: tpCompte.isEnNotreFaveur,
              isAnnule: tpCompte.isAnnule,
              compteIdAnnule: tpCompte.compteIdAnnule,
              quittanceId: tpCompte.quittanceId,
              quittancePlacementId: tpCompte.quittancePlacementId,
              compteTypeId: tpCompte.compteTypeId,
            });
          if (userId) {
                  nouveauCompte.createdBy = userId;
                  nouveauCompte.updatedBy = userId;
                }
      const compteSauvegarde = await   tx.getRepository(Compte).save(nouveauCompte);

      // 3. Transférer les TempCompteDetail vers CompteDetail
      if (tpCompte.compteDetails && tpCompte.compteDetails.length > 0) {
        const nouveauxDetails = tpCompte.compteDetails.map((tempDetail) => {

          const newDetail =  tx.getRepository(CompteDetail).create({
            deviseId: tempDetail.deviseId,
            coursDevise: tempDetail.coursDevise,
            debit: tempDetail.debit,
            credit: tempDetail.credit,
            isAnnule: tempDetail.isAnnule,
            compteTratieDetailIdAnnule: tempDetail.compteTratieDetailIdAnnule,
            compteRubriqueId: tempDetail.compteRubriqueId,
            compteId: compteSauvegarde.id,
          });
          
          // ✅ Injecter manuellement createdBy et updatedBy
          if (userId) {
            newDetail.createdBy = userId;
            newDetail.updatedBy = userId;
          }
          
          return newDetail;
        });
        await  tx.getRepository(CompteDetail).save(nouveauxDetails);
      }

      // 4. Supprimer le TempCompte original
      await  tx.getRepository(TempCompte).remove(tpCompte);

      // 5. Retourner le Compte final
      return await tx.getRepository(Compte).findOneOrFail( {
        where: { id: compteSauvegarde.id },
        relations: ['compteDetails', 'quittance', 'quittancePlacement', 'compteType'],
      });

  }
}