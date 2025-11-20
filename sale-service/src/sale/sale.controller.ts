import { Controller, Get, Post, Body, Param, ParseIntPipe } from '@nestjs/common';
import { SaleService } from './sale.service';
import { CreateSaleDto } from './dto/create-sale.dto';
import { SaleResponseDto } from './dto/sale-response.dto';

@Controller('sales')
export class SaleController {
  constructor(private readonly saleService: SaleService) {}

  @Post()
  async create(@Body() createSaleDto: CreateSaleDto): Promise<SaleResponseDto> {
    return this.saleService.create(createSaleDto);
  }

  @Get()
  async findAll(): Promise<SaleResponseDto[]> {
    return this.saleService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number): Promise<SaleResponseDto> {
    return this.saleService.findOne(id);
  }
}