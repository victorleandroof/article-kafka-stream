import { Controller, Post, Body, BadRequestException } from '@nestjs/common';
import { StockService } from './stock.service';

class ReserveStockDto {
  productId: number;
  quantity: number;
}

class ReleaseStockDto {
  productId: number;
  quantity: number;
}

@Controller('stock')
export class StockController {
  constructor(private readonly stockService: StockService) {}

  @Post('reserve')
  async reserveStock(@Body() reserveStockDto: ReserveStockDto) {
    const success = await this.stockService.reserveStock(
      reserveStockDto.productId,
      reserveStockDto.quantity
    );

    if (!success) {
      throw new BadRequestException('Unable to reserve stock - insufficient quantity');
    }

    return { success: true, message: 'Stock reserved successfully' };
  }

  @Post('release')
  async releaseStock(@Body() releaseStockDto: ReleaseStockDto) {
    await this.stockService.releaseReservedStock(
      releaseStockDto.productId,
      releaseStockDto.quantity
    );

    return { success: true, message: 'Reserved stock released successfully' };
  }
}